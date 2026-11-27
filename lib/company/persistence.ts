import {normalize,specs,type Company} from './model.ts';

export function validCompany(raw:unknown):raw is Company{
 try{
  const c=normalize(raw);
  if(!c||!c.id.trim()||c.id.length>120||!c.name.trim()||c.name.length>120||c.entity.length>250||c.evidence.length>500||c.checks.length>100)return false;
  if(JSON.stringify(raw).length>200000)return false;
  const r=raw as Company;
  if(c.evidence.length!==r.evidence.length||c.checks.length!==r.checks.length)return false;
  for(const spec of specs){
   const m=r.metrics?.[spec.id];
   if(m&&(!c.metrics[spec.id]||m.values.length!==spec.fields.length||!m.values.every(Number.isFinite)||!['disclosure','user'].includes(m.origin)))return false;
  }
  return true;
 }catch{return false;}
}
