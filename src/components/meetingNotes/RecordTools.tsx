import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Languages, Monitor, Users, X, Settings2, Copy, Check } from 'lucide-react';
import { MeetingNoteRecord, FloatingWidgetMode } from '../../types/meetingNotes';
import { InterpretationRoom, RoleType } from '../../types/vamx';
import { QrCodeDisplay, buildRoomJoinUrl } from '../QrCodeDisplay';
import { getRoomOnlineCount } from '../../utils/roomPresence';

export const RECORD_LANGUAGES = [['auto','自动识别'],['zh','中文'],['en','英语'],['ja','日语'],['ko','韩语'],['vi','越南语'],['fr','法语'],['de','德语'],['es','西班牙语'],['th','泰语'],['id','印尼语']] as const;
const languageName = (code: string) => RECORD_LANGUAGES.find(([c]) => c === code)?.[1] || code;
const field = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50';
type Update = (patch: Partial<MeetingNoteRecord>) => void;

export function RecordLanguageSettings({note, update}: {note: MeetingNoteRecord; update: Update}) {
  const mode = note.enableLiveTranslation ? note.translationMode === 'transcribe' ? 'fixed' : note.translationMode || 'fixed' : 'transcribe';
  return <div className="space-y-4">
    <label className="block space-y-2"><span>语言模式</span><select className={field} value={mode} onChange={e => update({translationMode: e.target.value as MeetingNoteRecord['translationMode'], enableLiveTranslation: e.target.value !== 'transcribe'})}>
      <option value="transcribe">仅转写</option><option value="fixed">固定语言翻译</option><option value="bilingual">双向互译</option><option value="multilingual">多语言翻译</option>
    </select></label>
    <div className="grid grid-cols-2 gap-3"><label className="space-y-2"><span>{mode === 'bilingual' ? '语言 A' : '识别语言'}</span><select className={field} value={note.sourceLang} onChange={e => update({sourceLang:e.target.value})}>{RECORD_LANGUAGES.filter(([c])=>mode !== 'bilingual' || c !== 'auto').map(([c,n])=><option key={c} value={c}>{n}</option>)}</select></label>
    {mode !== 'transcribe' && <label className="space-y-2"><span>{mode === 'bilingual' ? '语言 B' : '目标语言'}</span><select className={field} value={note.targetLang} onChange={e=>update({targetLang:e.target.value})}>{RECORD_LANGUAGES.filter(([c])=>c!=='auto').map(([c,n])=><option key={c} value={c}>{n}</option>)}</select></label>}</div>
    {mode === 'multilingual' && <>{(['inputLanguages','targetLanguages'] as const).map(key=><fieldset key={key} className="space-y-2"><legend className="mb-2">{key==='inputLanguages'?'可能使用的输入语言':'提供的字幕语言'}</legend><div className="flex flex-wrap gap-2">{RECORD_LANGUAGES.filter(([c])=>c!=='auto').map(([c,n])=><label key={c} className="flex items-center gap-1.5 rounded-lg border px-2 py-1.5"><input type="checkbox" checked={(note[key] || [key==='inputLanguages'?note.sourceLang:note.targetLang]).includes(c)} onChange={e=>{const values=note[key] || [key==='inputLanguages'?note.sourceLang:note.targetLang]; const next=e.target.checked?[...values,c]:values.filter(v=>v!==c);if(next.length) update({[key]:next});}}/>{n}</label>)}</div></fieldset>)}</>}
    <p className="text-xs leading-5 text-slate-500">语言变更适用于后续内容，已有原文和译文保留。同语言直接显示原文。</p>
    <label className="block space-y-2"><span>热词与专业术语</span><textarea className={field} placeholder="输入人名、产品名或专业术语，用逗号分隔" value={note.glossary || ''} onChange={e=>update({glossary:e.target.value})}/></label>
    <label className="flex items-center justify-between">自动朗读新译文<input type="checkbox" checked={!!note.autoReadTranslation} onChange={e=>update({autoReadTranslation:e.target.checked})}/></label>
  </div>;
}

export function RecordTools({note, onUpdate, room, onEnableCollaboration, onUpdateRoom, onOpenFloating}: {
  note:MeetingNoteRecord; onUpdate:Update; room?:InterpretationRoom; onEnableCollaboration?:()=>void;
  onUpdateRoom?:(updater:(r:InterpretationRoom)=>InterpretationRoom)=>void; onOpenFloating:(mode:FloatingWidgetMode)=>void;
}) {
  const [panel,setPanel]=useState<'language'|'display'|'collaboration'|'settings'|null>(null);
  const [invite,setInvite]=useState(false);
  const [copied,setCopied]=useState(false);
  const [display,setDisplay]=useState(false);
  const [content,setContent]=useState('bilingual');
  const [font,setFont]=useState(36);
  const [follow,setFollow]=useState(true);
  const [displayLang,setDisplayLang]=useState(note.targetLang);
  const [popup,setPopup]=useState<Window|null>(null);
  const [message,setMessage]=useState('');
  const screen=useRef<HTMLDivElement>(null);
  const tail=useRef<HTMLDivElement>(null);
  const lastSpoken=useRef('');
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setPanel(null);setDisplay(false);setInvite(false);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  useEffect(()=>{if(follow)tail.current?.scrollIntoView({block:'end'});},[note.rawTranscript.length,follow,display]);
  useEffect(()=>()=>{popup?.close();},[popup]);
  useEffect(()=>{const seg=note.rawTranscript.at(-1);if(!note.autoReadTranslation || !seg?.translatedText || lastSpoken.current===seg.id || !('speechSynthesis' in window))return;lastSpoken.current=seg.id;const utterance=new SpeechSynthesisUtterance(seg.translatedText);utterance.lang=note.targetLang;window.speechSynthesis.speak(utterance);},[note.rawTranscript,note.autoReadTranslation,note.targetLang]);
  const updateRoom=(patch:Partial<InterpretationRoom>)=>onUpdateRoom?.(r=>({...r,...patch,updatedAt:Date.now()}));
  const setRole=(id:string,role:RoleType)=>onUpdateRoom?.(r=>({...r,members:r.members.map(m=>m.id===id?{...m,role}:m),activeInterpreterId:r.activeInterpreterId===id && role!=='主译员'?'':r.activeInterpreterId,updatedAt:Date.now()}));
  const decideSpeakerRequest=(requestId:string,approve:boolean)=>onUpdateRoom?.(r=>{
    const request=(r.speakerRequests || []).find(item=>item.id===requestId);
    if(!request) return r;
    const memberId=request.memberId || `guest-speaker-${request.id}`;
    const existing=r.members.find(m=>m.id===memberId || m.name===request.requesterName);
    const members=approve ? existing
      ? r.members.map(m=>m.id===existing.id?{...m,role:'发言人' as RoleType,micReady:true}:m)
      : [...r.members,{id:memberId,name:request.requesterName,role:'发言人' as RoleType,orgId:r.orgId,online:true,micReady:true,network:request.network,device:'远程参会端麦克风'}]
      : r.members;
    return {...r,members,activeSpeakerId:approve?(existing?.id || memberId):r.activeSpeakerId,
      speakerRequests:(r.speakerRequests || []).map(item=>item.id===requestId?{...item,status:approve?'approved' as const:'rejected' as const}:approve && item.status==='approved'?{...item,status:'ended' as const}:item),updatedAt:Date.now()};
  });
  const endSpeaker=()=>onUpdateRoom?.(r=>({...r,activeSpeakerId:r.members.find(m=>m.role==='主持人')?.id || '',members:r.members.map(m=>m.id===r.activeSpeakerId && m.role==='发言人'?{...m,role:'听众' as RoleType,micReady:false}:m),speakerRequests:(r.speakerRequests || []).map(item=>item.status==='approved'?{...item,status:'ended' as const}:item),updatedAt:Date.now()}));
  const openWindow=()=>{const w=window.open('','vamx-record-captions','width=1100,height=720');if(!w){setMessage('请允许弹出窗口后重试');return;}w.document.title=`${note.title} · 字幕`;w.document.body.style.margin='0';setPopup(w);};
  const captions=<div style={{background:'#0b1220',color:'#f8fafc',height:'100vh',overflowY:'auto',fontFamily:'system-ui',padding:'36px',boxSizing:'border-box'}}>
    <div style={{fontSize:14,color:'#94a3b8',marginBottom:36}}>{note.title} · {languageName(displayLang)}</div>
    <div style={{maxWidth:1000,margin:'auto'}}>{note.rawTranscript.length===0?<p style={{fontSize:font,color:'#94a3b8'}}>等待发言…</p>:note.rawTranscript.map(seg=><div key={seg.id} style={{marginBottom:32}}>{content!=='target'&&<p style={{fontSize:content==='bilingual'?font*.7:font,color:content==='bilingual'?'#94a3b8':'white',lineHeight:1.65}}>{seg.sourceText}</p>}{content!=='source'&&<p style={{fontSize:font,lineHeight:1.65}}>{seg.lang===displayLang?seg.sourceText:((seg as typeof seg & {translations?:Record<string,string>}).translations?.[displayLang] || (displayLang===note.targetLang?seg.translatedText:'') || '')}</p>}</div>)}<div ref={tail}/></div>
  </div>;
  return <>
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
      <button className={`${button} ${note.enableLiveTranslation?'!border-blue-200 !bg-blue-50 !text-blue-700':''}`} onClick={()=>setPanel('language')}><Languages size={15}/>{note.enableLiveTranslation?'实时翻译已开启':'语言与翻译'}</button>
      <button className={button} onClick={()=>setPanel('display')}><Monitor size={15}/>字幕展示</button>
      <button className={button} onClick={()=>setPanel('collaboration')}><Users size={15}/>{room?'会议协作':'邀请参与'}</button>
      <button className={button} onClick={()=>setPanel('settings')}><Settings2 size={15}/>记录设置</button>
      {note.recordingState==='ended'&&<span className="text-xs text-slate-500 ml-auto">已自动保存至全部文件</span>}
    </div>
    {panel&&<div className="fixed inset-0 z-[80] bg-slate-950/30 flex items-center justify-center p-4" onClick={()=>setPanel(null)}><section role="dialog" aria-modal="true" aria-label="记录设置" className="w-full max-w-lg max-h-[85vh] overflow-auto rounded-2xl bg-white shadow-xl" onClick={e=>e.stopPropagation()}>
      <header className="flex items-center justify-between border-b p-5"><h2 className="font-semibold">{{language:'语言与翻译',display:'字幕展示',collaboration:'会议协作',settings:'记录设置'}[panel]}</h2><button aria-label="关闭" onClick={()=>setPanel(null)}><X size={18}/></button></header>
      <div className="p-5 text-sm space-y-5">
      {panel==='language'&&<RecordLanguageSettings note={note} update={onUpdate}/>}
      {panel==='display'&&<><label className="block space-y-2">显示内容<select className={field} value={content} onChange={e=>setContent(e.target.value)}><option value="bilingual">双语对照</option><option value="source">仅看原文</option><option value="target">仅看译文</option></select></label><div className="grid grid-cols-2 gap-3"><label>字幕语言<select className={field} value={displayLang} onChange={e=>setDisplayLang(e.target.value)}>{Array.from(new Set([note.sourceLang,...(note.targetLanguages || [note.targetLang])])).map(c=><option key={c} value={c}>{languageName(c)}</option>)}</select></label><label>字号<select className={field} value={font} onChange={e=>setFont(Number(e.target.value))}>{[24,36,48,64].map(n=><option key={n} value={n}>{n}px</option>)}</select></label></div><label className="flex gap-2"><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/>跟随最新内容</label><div className="grid grid-cols-2 gap-3"><button className={button} onClick={()=>{setDisplay(true);setPanel(null);}}>专注阅读</button><button className={button} onClick={()=>{setDisplay(true);setPanel(null);requestAnimationFrame(()=>screen.current?.requestFullscreen?.().catch(()=>setMessage('可在当前窗口查看字幕')));}}>全屏投屏</button><button className={button} onClick={openWindow}>独立窗口</button><button className={button} onClick={()=>{onOpenFloating('transcript');setPanel(null);}}>字幕浮窗</button></div></>}
      {panel==='settings'&&<><label className="flex justify-between items-center">保存原始录音<input type="checkbox" checked={note.saveRecording!==false} disabled={note.recordingState==='recording'||note.recordingState==='paused'} onChange={e=>onUpdate({saveRecording:e.target.checked})}/></label><p className="text-xs text-slate-500 leading-5">音频采集用于实时处理，保存录音需另外取得参与者同意。此设置在开始记录前调整。</p><label className="flex justify-between items-center">结束后自动生成纪要<input type="checkbox" checked={note.autoGenerateMinutes!==false} onChange={e=>onUpdate({autoGenerateMinutes:e.target.checked})}/></label><p className="text-xs text-slate-500 leading-5">纪要未生成时，原文和笔记仍会保存。会后内容默认仅自己可见。</p></>}
      {panel==='collaboration'&&(!room?<div className="space-y-4"><p className="text-slate-600 leading-6">为当前记录开启会议协作，邀请听众查看字幕、收听和申请发言。</p><button className="w-full rounded-lg bg-blue-600 py-3 text-white" onClick={onEnableCollaboration}>开启会议协作</button></div>:<>
        <div className="flex items-center justify-between"><span>{getRoomOnlineCount(room)} 人在线 · {room.status}</span><button className={button} disabled={!room.entryOpen || room.status==='已结束'} onClick={()=>setInvite(true)}>邀请听众</button></div>
        <label className="flex justify-between">人工同传<input type="checkbox" checked={!!room.humanInterpretationEnabled} onChange={e=>updateRoom({humanInterpretationEnabled:e.target.checked,activeInterpreterId:e.target.checked?room.activeInterpreterId:''})}/></label>
        {(room.speakerRequests || []).some(request=>request.status==='pending')&&<div className="space-y-2"><h3 className="font-medium">发言申请</h3>{(room.speakerRequests || []).filter(request=>request.status==='pending').map(request=><div key={request.id} className="flex items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50 p-3"><span>{request.requesterName}<small className="ml-2 text-slate-500">{request.requestedAt}</small></span><div className="flex gap-2"><button className={button} onClick={()=>decideSpeakerRequest(request.id,false)}>拒绝</button><button className="rounded-lg bg-blue-600 px-3 py-2 text-xs text-white" onClick={()=>decideSpeakerRequest(request.id,true)}>批准</button></div></div>)}</div>}
        {room.activeSpeakerId && room.activeSpeakerId!==room.members.find(m=>m.role==='主持人')?.id&&<div className="flex items-center justify-between rounded-lg border p-3"><span>正在发言：{room.members.find(m=>m.id===room.activeSpeakerId)?.name || '远程发言人'}</span><button className={button} onClick={endSpeaker}>结束发言</button></div>}
        <div className="space-y-2">{room.members.map(m=><div key={m.id} className="rounded-lg border p-3 space-y-2"><div className="flex items-center justify-between gap-2"><span>{m.name}<small className="ml-2 text-slate-500">{m.online?'在线':'离线'}</small></span><select className="border rounded-md px-2 py-1 text-xs" value={m.role} disabled={m.role==='主持人'} onChange={e=>setRole(m.id,e.target.value as RoleType)}>{(['主持人','听众','发言人',...(room.humanInterpretationEnabled?['主译员','替补译员']:[])]).map(r=><option key={r}>{r}</option>)}</select></div>{m.role!=='主持人'&&<div className="flex gap-3 text-xs">{['主译员','替补译员'].includes(m.role)&&<button className="text-blue-600" disabled={!m.online} onClick={()=>updateRoom({activeInterpreterId:m.id})}>{room.activeInterpreterId===m.id?'当前发布译音':'接管译音'}</button>}<button className="text-rose-600" onClick={()=>onUpdateRoom?.(r=>({...r,members:r.members.filter(x=>x.id!==m.id),activeInterpreterId:r.activeInterpreterId===m.id?'':r.activeInterpreterId,activeSpeakerId:r.activeSpeakerId===m.id?'host':r.activeSpeakerId}))}>移除成员</button></div>}</div>)}</div>
        <label className="flex justify-between">允许新成员入场<input type="checkbox" checked={room.entryOpen} onChange={e=>updateRoom({entryOpen:e.target.checked})}/></label><label className="block space-y-2">访问密码<input className={field} type="password" autoComplete="new-password" value={room.viewerPassword || ''} onChange={e=>updateRoom({viewerPassword:e.target.value,accessPolicy:e.target.value?'受控访问':'公开邀请'})}/></label>
        <button className={button} onClick={()=>updateRoom({inviteCode:String(Math.floor(100000+Math.random()*900000))})}>更换入场码</button>
        <p className="text-xs text-slate-500">听众默认关闭麦克风。只有主持人授权的发言人可以发言；会后文件需另外分享。</p>
      </>)}
      {message&&<p role="status" className="text-amber-700 text-xs">{message}</p>}
      </div></section></div>}
    {invite&&room&&<div className="fixed inset-0 z-[90] bg-slate-950/30 flex items-center justify-center p-4" onClick={()=>setInvite(false)}><div role="dialog" aria-modal="true" aria-label="邀请听众" className="bg-white rounded-2xl p-6 w-full max-w-sm text-center space-y-4" onClick={e=>e.stopPropagation()}><div className="flex justify-between items-center"><h2 className="font-semibold">{note.title}</h2><button aria-label="关闭邀请" onClick={()=>setInvite(false)}><X size={18}/></button></div><p className="text-sm text-slate-500">{(room.subtitleLanguages || []).map(languageName).join(' · ')}</p><p className="text-sm">入场码 <b className="tracking-widest ml-2">{room.inviteCode}</b></p><QrCodeDisplay value={buildRoomJoinUrl(room.inviteCode,room.id)} downloadFilename="VAMX-邀请.png" downloadLabel="下载二维码"/><input aria-label="邀请链接" className={field} readOnly value={buildRoomJoinUrl(room.inviteCode,room.id)}/><button className={button} onClick={()=>navigator.clipboard.writeText(buildRoomJoinUrl(room.inviteCode,room.id)).then(()=>setCopied(true)).catch(()=>setCopied(false))}>{copied?<Check size={14}/>:<Copy size={14}/>} {copied?'已复制':'复制链接'}</button></div></div>}
    {display&&<div ref={screen} className="fixed inset-0 z-[100] bg-slate-950"><button className="absolute top-4 right-4 z-10 text-white bg-slate-700 rounded-lg px-4 py-2" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();setDisplay(false);}}>退出展示</button>{captions}</div>}
    {popup&&!popup.closed&&createPortal(captions,popup.document.body)}
  </>;
}
