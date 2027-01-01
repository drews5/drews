const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
export function fitRect(rect,W,H){
  W=Math.max(1,W);H=Math.max(1,H)
  const w=clamp(rect.w,Math.min(64,W),W),h=clamp(rect.h,Math.min(64,H),H)
  return {x:clamp(rect.x,0,W-w),y:clamp(rect.y,0,H-h),w,h}
}
export function dragRect(rect,mode,dx,dy,W,H){
  const r=fitRect(rect,W,H)
  if(mode==='move')return fitRect({...r,x:r.x+dx,y:r.y+dy},W,H)
  let left=r.x,right=r.x+r.w,top=r.y,bottom=r.y+r.h
  const minW=Math.min(64,W),minH=Math.min(64,H)
  if(mode.includes('w'))left=clamp(left+dx,0,right-minW)
  if(mode.includes('e'))right=clamp(right+dx,left+minW,W)
  if(mode.includes('n'))top=clamp(top+dy,0,bottom-minH)
  if(mode.includes('s'))bottom=clamp(bottom+dy,top+minH,H)
  return {x:left,y:top,w:right-left,h:bottom-top}
}
export function fromFractions(r,W,H){
  const d={x:.05,y:.04,w:.9,h:.92}
  if(!r||!['x','y','w','h'].every(k=>Number.isFinite(r[k])))r=d
  return fitRect({x:r.x*W,y:r.y*H,w:r.w*W,h:r.h*H},W,H)
}
export function toFractions(r,W,H){
  return {x:r.x/W,y:r.y/H,w:r.w/W,h:r.h/H}
}
export function fontPoints(value){
  const n=Number(value)
  return Number.isFinite(n)?clamp(Math.round(n),1,1000):null
}
