import React, { useEffect, useMemo, useRef, useState } from 'react'
import sample from './sample.json'

const STORAGE='en_tts_dataset_v1'

function useLocal(key, initial){
  const [v,setV]=useState(()=>{try{const s=localStorage.getItem(key);return s?JSON.parse(s):initial}catch{return initial}})
  useEffect(()=>{try{localStorage.setItem(key, JSON.stringify(v))}catch{}},[key,v])
  return [v,setV]
}

function useUSVoice(){
  const [voice, setVoice] = useState(null)
  useEffect(()=>{
    function pick(){
      const voices = window.speechSynthesis?.getVoices?.() || []
      // Prefer en-US voices
      const us = voices.filter(v=> v.lang && v.lang.toLowerCase().startsWith('en-us'))
      setVoice(us[0] || voices.find(v=> v.lang?.toLowerCase().startsWith('en')) || null)
    }
    pick()
    if(typeof window !== 'undefined'){
      window.speechSynthesis?.addEventListener?.('voiceschanged', pick)
      return ()=> window.speechSynthesis?.removeEventListener?.('voiceschanged', pick)
    }
  },[])
  return voice
}

function speak(text, voice){
  if(!text) return
  const u = new SpeechSynthesisUtterance(text)
  if(voice) u.voice = voice
  u.lang = voice?.lang || 'en-US'
  u.rate = 1.0
  u.pitch = 1.0
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

export default function App(){
  const [dataset, setDataset] = useLocal(STORAGE, sample)
  const [idx, setIdx] = useState(0)
  const [showCn, setShowCn] = useState(true)
  const voice = useUSVoice()

  useEffect(()=>{
    if('serviceWorker' in navigator){
      window.addEventListener('load', ()=> navigator.serviceWorker.register('/sw.js').catch(()=>{}))
    }
  },[])

  const item = dataset.length ? dataset[idx % dataset.length] : null

  function next(){ setIdx(i=> i+1); setShowCn(true) }

  function onImport(e){
    const f=e.target.files?.[0]; if(!f) return
    const reader = new FileReader()
    reader.onload = ()=>{
      try{
        const text = String(reader.result || '')
        let arr = []
        if(f.name.endsWith('.json')){
          arr = JSON.parse(text)
        } else {
          arr = parseCSV(text)
        }
        const clean = arr.map(x => ({
          en: (x.en||'').trim(),
          ipa: (x.ipa||'').trim(),
          cn: (x.cn||'').trim(),
          eg_en: (x.eg_en||'').trim(),
          eg_cn: (x.eg_cn||'').trim(),
        })).filter(x => x.en)
        if(clean.length){ setDataset(clean); setIdx(0); alert('导入成功：'+clean.length+' 条') }
        else { alert('没有读到有效数据。需要列：en, ipa(可选), cn, eg_en(例句), eg_cn(例句中文)。') }
      }catch(err){ alert('导入失败：'+err.message) }
      e.target.value=''
    }
    reader.readAsText(f, 'utf-8')
  }

  return (
    <div className="wrap">
      <header>
        <h1>EN Trainer · 单词 + 美式音标 + 发音 + 例句</h1>
        <div className="row">
          <input type="file" accept=".csv,.json" onChange={onImport} title="导入 CSV/JSON：en,ipa,cn,eg_en,eg_cn" />
          <button onClick={next}>换一个</button>
          <button onClick={()=> setShowCn(s=>!s)}>{showCn? '隐藏中文':'显示中文'}</button>
        </div>
      </header>

      <div className="card">
        {!item && <div className="muted">暂无数据，请导入 CSV/JSON（模板见仓库 import-template.csv）。</div>}
        {item && (<>
          <div className="word">{item.en}</div>
          <div className="ipa">{item.ipa || ''}</div>
          <div className="row" style={{marginTop:10}}>
            <button className="primary" onClick={()=> speak(item.en, voice)}>🔊 单词发音</button>
            {item.eg_en && <button onClick={()=> speak(item.eg_en, voice)}>🔊 例句朗读</button>}
          </div>
          {showCn && (<>
            <div className="cn">{item.cn}</div>
            {item.eg_en && <div className="eg">{item.eg_en}</div>}
            {item.eg_cn && <div className="egcn">{item.eg_cn}</div>}
          </>)}
          {!showCn && item.eg_en && <div className="eg" style={{opacity:.9}}>{item.eg_en}</div>}
          <div className="muted" style={{marginTop:10}}>提示：若无法发音，请确认设备未静音，并在页面上先点击任意按钮启用音频。</div>
        </>)}
      </div>

      <div className="card" style={{marginTop:12}}>
        <div className="muted">
          CSV 列：<code>en, ipa, cn, eg_en, eg_cn</code> · 建议使用美式音标（IPA）。语音合成使用你设备的 <b>en-US</b> 语音。
        </div>
      </div>

      <footer>Built for daily practice · 所有数据保存在你的浏览器本地</footer>
    </div>
  )
}

function parseCSV(text){
  const lines = text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.trim().length>0)
  if(lines.length===0) return []
  const headers = lines[0].split(',').map(h=>h.trim().toLowerCase())
  const idx = (k)=> headers.indexOf(k)
  const iEn=idx('en'), iIpa=idx('ipa'), iCn=idx('cn'), iEgEn=idx('eg_en'), iEgCn=idx('eg_cn')
  const out = []
  for(let i=1;i<lines.length;i++){
    const cols = splitCSVLine(lines[i])
    out.push({
      en: cols[iEn]||'',
      ipa: cols[iIpa]||'',
      cn: cols[iCn]||'',
      eg_en: cols[iEgEn]||'',
      eg_cn: cols[iEgCn]||'',
    })
  }
  return out
}
function splitCSVLine(line){
  const res=[]; let cur=''; let inside=false
  for(let i=0;i<line.length;i++){
    const ch=line[i]
    if(ch==='"'){ inside=!inside; continue }
    if(ch===',' && !inside){ res.push(cur); cur=''; continue }
    cur+=ch
  }
  res.push(cur)
  return res.map(s=>s.trim())
}
