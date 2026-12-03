import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {mkdirSync,readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
const dir=process.env.DATA_DIR || './data'; mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(path.join(dir,'elo.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY,slug TEXT UNIQUE NOT NULL,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,expires INTEGER NOT NULL);`);
const getAdmin=()=>db.prepare('SELECT value FROM settings WHERE key=?').get('admin')?.value;
const attempts=new Map();
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>2200000)throw Error('Envie uma imagem menor que 1,5 MB.');}return JSON.parse(text||'{}');}
export function validate(p){
 if(typeof p.name!=='string'||!p.name.trim()||p.name.length>100)throw Error('Informe um nome com até 100 caracteres.');
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)||p.slug.length>70||['admin','api','login','setup'].includes(p.slug))throw Error('Use um endereço com letras minúsculas, números e hífens.');
 if(!['sage','sand','rose','night'].includes(p.theme))throw Error('Escolha uma identidade visual.');
 if(p.whatsapp && !/^\d{10,15}$/.test(p.whatsapp))throw Error('WhatsApp: informe país, DDD e número, somente dígitos.');
 if(p.instagram && !/^[\w.]{1,30}$/.test(p.instagram))throw Error('Informe apenas o usuário do Instagram, sem @.');
 if(typeof p.bio!=='string'||p.bio.length>200)throw Error('A descrição deve ter até 200 caracteres.');
 if(p.photo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.photo)||p.photo.length>2100000))throw Error('Use uma foto JPG, PNG ou WebP de até 1,5 MB.');
 if(!Array.isArray(p.links)||p.links.length>20)throw Error('Adicione até 20 links.');
 for(const l of p.links){if(typeof l.title!=='string'||!l.title.trim()||l.title.length>80)throw Error('Dê um título de até 80 caracteres a cada link.');let u;try{u=new URL(l.url);}catch{throw Error('Informe um endereço válido para cada link.');}if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Os links devem começar com https:// ou http://.');}
 return {name:p.name.trim(),slug:p.slug,theme:p.theme,bio:p.bio,photo:p.photo||'',whatsapp:p.whatsapp||'',instagram:p.instagram||'',links:p.links.map(l=>({title:l.title.trim(),url:l.url})),published:!!p.published};
}
const server=http.createServer(async(req,res)=>{try{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('X-Frame-Options','DENY');
 const url=new URL(req.url,'http://localhost');const route=url.pathname;
 if(route.startsWith('/api/')){
 if(!['GET','HEAD'].includes(req.method)&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Origem não permitida.'});
 const token=req.headers.cookie?.match(/(?:^|; )elo_session=([a-f0-9]+)/)?.[1];const session=token&&db.prepare('SELECT expires FROM sessions WHERE token=?').get(token);const authed=session?.expires>Date.now();
 if(route==='/api/auth'&&req.method==='GET')return json(res,200,{setup:!getAdmin(),authenticated:!!authed});
 if(['/api/setup','/api/login'].includes(route)&&req.method==='POST'){
 const ip=req.socket.remoteAddress;const a=attempts.get(ip);if(a&&a.until>Date.now()&&a.count>=10)return json(res,429,{error:'Muitas tentativas. Aguarde 15 minutos.'});
 const {password}=await body(req);if(typeof password!=='string'||password.length<10||password.length>128)return json(res,400,{error:'Use uma senha de 10 a 128 caracteres.'});
 if(route==='/api/setup'){if(getAdmin())return json(res,409,{error:'O painel já foi configurado.'});const salt=randomBytes(16).toString('hex');db.prepare('INSERT INTO settings VALUES (?,?)').run('admin',salt+':'+scryptSync(password,salt,64).toString('hex'));}
 else{const admin=getAdmin();if(!admin)return json(res,400,{error:'Configure o painel primeiro.'});const [salt,hash]=admin.split(':');if(!timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,'hex'))){attempts.set(ip,{count:(a?.until>Date.now()?a.count:0)+1,until:Date.now()+900000});return json(res,401,{error:'Senha incorreta.'});}}
 attempts.delete(ip);const t=randomBytes(32).toString('hex');db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());db.prepare('INSERT INTO sessions VALUES (?,?)').run(t,Date.now()+604800000);res.setHeader('Set-Cookie',`elo_session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${process.env.COOKIE_SECURE==='true'?'; Secure':''}`);return json(res,200,{ok:true});
 }
 if(route.startsWith('/api/public/')&&req.method==='GET'){const row=db.prepare('SELECT * FROM profiles WHERE slug=?').get(decodeURIComponent(route.slice(12)));if(!row)return json(res,404,{error:'Perfil não encontrado.'});const p=JSON.parse(row.data);return p.published?json(res,200,{...p,id:row.id}):json(res,404,{error:'Este perfil ainda não está publicado.'});}
 if(!authed)return json(res,401,{error:'Entre no painel para continuar.'});
 if(route==='/api/logout'&&req.method==='POST'){db.prepare('DELETE FROM sessions WHERE token=?').run(token);res.setHeader('Set-Cookie','elo_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return json(res,200,{ok:true});}
 if(route==='/api/profiles'&&req.method==='GET')return json(res,200,db.prepare('SELECT * FROM profiles ORDER BY rowid').all().map(r=>({...JSON.parse(r.data),id:r.id})));
 if(route==='/api/profiles'&&req.method==='POST'){const p=validate(await body(req));const id=randomBytes(12).toString('hex');db.prepare('INSERT INTO profiles VALUES (?,?,?)').run(id,p.slug,JSON.stringify(p));return json(res,201,{...p,id});}
 const match=route.match(/^\/api\/profiles\/([a-f0-9]+)$/);if(match){const row=db.prepare('SELECT * FROM profiles WHERE id=?').get(match[1]);if(!row)return json(res,404,{error:'Perfil não encontrado.'});if(req.method==='PUT'){const p=validate(await body(req));if(p.slug!==row.slug)throw Error('O endereço é permanente para preservar seu NFC.');db.prepare('UPDATE profiles SET data=? WHERE id=?').run(JSON.stringify(p),row.id);return json(res,200,{...p,id:row.id});}if(req.method==='DELETE'){db.prepare('DELETE FROM profiles WHERE id=?').run(row.id);return json(res,200,{ok:true});}}
 return json(res,404,{error:'Rota não encontrada.'});
 }
 const file=path.resolve('dist','.'+decodeURIComponent(route));const base=path.resolve('dist');const target=file.startsWith(base+path.sep)&&existsSync(file)&&path.extname(file)?file:path.join(base,'index.html');if(!existsSync(target))return json(res,503,{error:'Execute npm run build para preparar o site.'});const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream'});res.end(readFileSync(target));
 }catch(e){json(res,400,{error:e.message.includes('UNIQUE')?'Este endereço já está em uso. Escolha outro.':e.message});}});
if(process.env.NODE_ENV!=='test')server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Elo disponível na porta '+(process.env.PORT||3000)));
