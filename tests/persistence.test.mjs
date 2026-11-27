import test from 'node:test';
import assert from 'node:assert/strict';
import {validCompany} from '../lib/company/persistence.ts';
import seeds from '../db/seed/companies.json' with {type:'json'};

test('Research validation preserves reports and rejects malformed records',()=>{
 assert.ok(seeds.every(validCompany));
 assert.equal(validCompany({...seeds[0],id:''}),false);
 assert.equal(validCompany({...seeds[0],evidence:[{}]}),false);
 assert.equal(validCompany({...seeds[0],metrics:{growth:{...seeds[0].metrics.growth,values:['22']}}}),false);
 assert.equal(validCompany({...seeds[0],metrics:{growth:{...seeds[0].metrics.growth,values:[Infinity]}}}),false);
});
const base=process.env.SHOULDIJOIN_TEST_URL;
test('Database API isolates visitors and preserves imports, updates and deletion',{skip:!base},async()=>{
 assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
 const url=base+'/api/workspace';
 async function get(cookie=''){
  const r=await fetch(url,{headers:{Cookie:cookie}});
  assert.equal(r.status,200);
  return {cookie:r.headers.get('set-cookie')?.split(';')[0]??cookie,data:await r.json()};
 }
 async function post(cookie,body,origin=new URL(base).origin){
  return fetch(url,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
 }
 const a=await get(),b=await get();
 assert.notEqual(a.cookie,b.cookie);
 assert.equal(a.data.companies.length,2);
 const company={...seeds[0],id:crypto.randomUUID(),name:'Persistence test'};
 try{
  assert.equal((await post(a.cookie,{action:'import',companies:[company]})).status,200);
  assert.ok((await get(a.cookie)).data.saved.some(c=>c.id===company.id));
  assert.ok(!(await get(b.cookie)).data.saved.some(c=>c.id===company.id));
  const edited={...company,name:'Updated research'};
  assert.equal((await post(a.cookie,{action:'save',company:edited})).status,200);
  await post(a.cookie,{action:'import',companies:[company]});
  assert.equal((await get(a.cookie)).data.saved.find(c=>c.id===company.id).name,'Updated research');
  assert.equal((await post(a.cookie,{action:'save',company:{id:'bad'}})).status,400);
  assert.equal((await post(a.cookie,{action:'save',company},'https://attacker.example')).status,403);
  assert.equal((await post(b.cookie,{action:'remove',id:company.id})).status,200);
  assert.ok((await get(a.cookie)).data.saved.some(c=>c.id===company.id));
  await post(a.cookie,{action:'remove',id:company.id});
  await post(a.cookie,{action:'import',companies:[company]});
  assert.ok(!(await get(a.cookie)).data.saved.some(c=>c.id===company.id));
 }finally{await post(a.cookie,{action:'remove',id:company.id});}
});
