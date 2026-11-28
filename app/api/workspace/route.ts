import {getDatabase} from '@/db';
import {cookies} from 'next/headers';
import {normalize,type Company} from '@/lib/company/model';
import seeds from '@/db/seed/companies.json';
import {validCompany} from '@/lib/company/persistence';

export const dynamic='force-dynamic';
const COOKIE='shouldijoin_workspace';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});

async function context(){
 const db=getDatabase();
 if(!db)throw Error('Database is unavailable.');
 const jar=await cookies();
 let token=jar.get(COOKIE)?.value;
 if(!token||! /^[a-f0-9]{64}$/.test(token)){
  token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  jar.set(COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:31536000});
 }
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const workspace=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
 return {db,workspace};
}

export async function GET(){
 try{
  const {db,workspace}=await context();
  await db.batch([
   ...seeds.map(({metadata,...company})=>db.prepare("INSERT OR IGNORE INTO company_reports(id,payload,metadata) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM seed_versions WHERE id='initial-reports-v1')").bind(company.id,JSON.stringify(company),JSON.stringify(metadata))),
   db.prepare("INSERT OR IGNORE INTO seed_versions(id) VALUES('initial-reports-v1')"),
  ]);
  const [reports,saved]=await Promise.all([
   db.prepare('SELECT payload,metadata FROM company_reports ORDER BY id').all<{payload:string;metadata:string}>(),
   db.prepare('SELECT payload FROM research WHERE workspace=? ORDER BY id').bind(workspace).all<{payload:string}>(),
  ]);
  return json({companies:reports.results.map(r=>({...JSON.parse(r.payload),metadata:JSON.parse(r.metadata)})),saved:saved.results.map(r=>JSON.parse(r.payload))});
 }catch{return json({error:'Could not load company research. Please retry.'},503);}
}

export async function POST(request:Request){
 const site=request.headers.get('sec-fetch-site');
 if(site==='cross-site'||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Request rejected.'},403);
 const origin=request.headers.get('origin');
 if(origin){
  const allowed=new Set([new URL(request.url).origin,'https://should-i-join.promptalchemistlabs.chatgpt.site','https://public-apps-sayyidkhan.zocomputer.io']);
  if(!allowed.has(origin))return json({error:'Request rejected.'},403);
 }
 if(Number(request.headers.get('content-length')??0)>1048576)return json({error:'Research is too large.'},413);
 try{
  const text=await request.text();
  if(text.length>1048576)return json({error:'Research is too large.'},413);
  const body=JSON.parse(text);
  if(!['save','remove','import'].includes(body?.action))return json({error:'Invalid action.'},400);
  if(body.action==='save'&&!validCompany(body.company))return json({error:'Invalid company research.'},400);
  if(body.action==='remove'&&(typeof body.id!=='string'||body.id.length>120))return json({error:'Invalid company.'},400);
  if(body.action==='import'&&(!Array.isArray(body.companies)||body.companies.length>500||!body.companies.every(validCompany)))return json({error:'Invalid browser research. Original data was kept.'},400);
  const {db,workspace}=await context();
  if(body.action==='save'){
   const company=normalize(body.company)!;
   await db.prepare('INSERT INTO research(workspace,id,payload) VALUES(?,?,?) ON CONFLICT(workspace,id) DO UPDATE SET payload=excluded.payload').bind(workspace,company.id,JSON.stringify(company)).run();
  }else if(body.action==='remove'){
   await db.prepare('DELETE FROM research WHERE workspace=? AND id=?').bind(workspace,body.id).run();
  }else{
   const rows:Company[]=body.companies.map(normalize);
   await db.batch([
    ...rows.map(c=>db.prepare('INSERT OR IGNORE INTO research(workspace,id,payload) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM workspace_imports WHERE workspace=?)').bind(workspace,c.id,JSON.stringify(c),workspace)),
    db.prepare('INSERT OR IGNORE INTO workspace_imports(workspace) VALUES(?)').bind(workspace),
   ]);
  }
  return json({ok:true});
 }catch{return json({error:'Could not save research. Please retry.'},503);}
}
