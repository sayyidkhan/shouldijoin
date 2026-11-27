'use client';
import {useEffect,useRef,useState} from 'react';
import {normalize,type Company} from '@/lib/company/model';

type Meta={ticker:string;sector:string;aliases:string[]};
const endpoint=(process.env.NEXT_PUBLIC_APP_BASE_PATH??'')+'/api/workspace';
async function request(body?:unknown){
 const response=await fetch(endpoint,{method:body?'POST':'GET',credentials:'same-origin',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json() as {error?:string;companies:(Company&{metadata:Meta})[];saved:Company[]};
 if(!response.ok)throw Error(data.error??'Database unavailable. Please retry.');
 return data;
}
export function useWorkspace(){
 const [curated,setCurated]=useState<Company[]>([]),[metadata,setMetadata]=useState<Record<string,Meta>>({}),[saved,setSaved]=useState<Company[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const previous=useRef<Company[]>([]),pending=useRef(new Map<string,unknown>()),busy=useRef(false),loaded=useRef(false);
 async function flush(){
  if(busy.current)return;
  busy.current=true;setSaving(true);
  try{
   while(pending.current.size){
    const [id,operation]=pending.current.entries().next().value!;
    await request(operation);
    if(pending.current.get(id)===operation)pending.current.delete(id);
   }
   setError('');
  }catch(e){setError((e as Error).message);}
  finally{busy.current=false;setSaving(false);}
 }
 async function load(){
  try{
   setError('');
   let data=await request();
   let raw:string|null=null;
   try{raw=localStorage.getItem('shouldijoin.workspace.v2')??localStorage.getItem('shouldijoin.workspace.v1');}catch{}
   if(raw){
    const values=JSON.parse(raw);
    if(!Array.isArray(values)||values.some(v=>!normalize(v)))throw Error('Browser research could not be imported. Your original data is still kept in this browser.');
    await request({action:'import',companies:values.map(normalize)});
    data=await request();
   }
   setCurated(data.companies);
   setMetadata(Object.fromEntries(data.companies.map((c:Company&{metadata:Meta})=>[c.id,c.metadata])));
   previous.current=data.saved;
   setSaved(data.saved);
   loaded.current=true;setReady(true);
  }catch(e){setError((e as Error).message);}
 }
 useEffect(()=>{void load();},[]);
 useEffect(()=>{
  if(!loaded.current)return;
  for(const c of saved)if(JSON.stringify(previous.current.find(p=>p.id===c.id))!==JSON.stringify(c))pending.current.set(c.id,{action:'save',company:c});
  for(const c of previous.current)if(!saved.some(s=>s.id===c.id))pending.current.set(c.id,{action:'remove',id:c.id});
  previous.current=saved;
  if(pending.current.size)void flush();
 },[saved]);
 return {curated,metadata,saved,setSaved,ready,error,saving,retry:()=>void(loaded.current?flush():load())};
}
