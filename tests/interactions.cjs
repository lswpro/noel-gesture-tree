'use strict';
module.exports = function interactions() {
  // Synthetic hands in metric coordinates. Exercise different scales, mirrored
  // hands and hands rotated in the camera plane, at multiple positions.
  function mockHand(pose,x=.5,y=.5,scale=.2,angle=0,mirror=1){
   const pts=[[0,1],[.26,.81],[.47,.62],[.62,.48],[.78,.38]];
   const n={open:4,v:2,fist:0,point:1,pinch:4,idle:2}[pose];
   for(let i=0;i<4;i++){
    const xx=[.39,.11,-.17,-.43][i],yy=[.06,0,.06,.19][i];
    pts.push([xx,yy]);if(i<n)pts.push([xx*1.24,yy-.4],[xx*1.47,yy-.65],[xx*1.8,yy-.88]);
    else pts.push([xx,yy-.28],[xx,yy+.01],[xx*.91,yy+.33])
   }
   if(pose==='pinch'){pts[8]=[.5,-.23];pts[4]=[.57,-.18]}
   if(pose==='fist')pts[4]=[.36,.38];
   const metric=pts.map(([a,b])=>({x:(a*cos(angle)+b*sin(angle))*scale*mirror,y:(-a*sin(angle)+b*cos(angle))*scale,z:0}));
   const lm=metric.map(a=>({x:x+(a.x-metric[9].x)*.75,y:y+a.y-metric[9].y,z:0}));
   return [lm,metric]
  }
  let n=0;
  for(let name of ['open','v','fist','point','pinch']){
   for(let a of [0,1.33,2.8,-.73])for(let size of [.07,.26])for(let mirror of [-1,1]){
   const [pixel,metric]=mockHand(name,.5,.5,size,a,mirror);
   assert.equal(classify(pixel,metric,4/3),name);
   assert.equal(classify(pixel,null,4/3),name);n+=2
   }
  }
  assert.equal(n,160);
  function send(pose,num,x=.5,y=.5){for(let i=0;i<num;i++){t+=.042;applyHand(...mockHand(pose,x,y))}}
  t=2;send('open',3);assert.equal(targetSpread,0);send('open',1);assert.equal(targetSpread,1);
  send('fist',4);assert.equal(targetSpread,0);
  send('fist',9,.28,.26);const right=turn,up=tilt;
  send('fist',9,.72,.74);assert(right<0&&turn>0);assert(up<tilt);assert(liftGoal>0);$('reversePan').click();assert(turn<0);$('reversePan').click();
  send('v',10);assert.equal(comets.length,14);send('v',38);assert.equal(comets.length,14);
  send('pinch',4);const ts=pulseAt;send('pinch',23);assert.equal(pulseAt,ts);
  send('point',6);assert(trails.length>0);const hold=turn;send('point',3,.3,.4);assert.equal(turn,hold);
  t+=1;applyHand(null);assert.equal(stable,'');assert.equal(frames,0);
  beginRound();elapsed=.02;
  for(let i=0;i<5;i++){
   session.items=[{x:.5,y:.38,v:.01,phase:-t*2.1}];session.spawn=1;
   trace(W*.5,H*.38);playRound()
  }
  assert(!session);assert.equal(pulseAt,t);
  beginRound();session.left=.01;playRound();assert(!session);
  beginRound();endRound();assert(!session);
  assert.equal(snowMode,1);$('snow').onclick();assert.equal(snowMode,2);$('snow').onclick();assert.equal(snowMode,0);$('snow').onclick();assert.equal(snowMode,1);
  $('toggle').onclick();assert.equal(targetSpread,1);$('reset').onclick();assert.equal(targetSpread,0);
  for(let i=0;i<3;i++)$('color').onclick();assert.equal(theme,0);
  clearPose();t+=1;const initial=t;
  send('point',1,.53,.58);assert.equal(stable,'point');assert.equal(cursor.hand,true);assert.equal(t,cursor.last);
  const input=(x,y)=>({x:1-(bounds().left+x*bounds().width),y:bounds().top+y*bounds().height});
  for(const level of [85,100,120,145,180]){
   $('gain').value=String(level);$('gain').oninput();const b=bounds();
   assert(b.left>=0&&b.top>=0&&b.top+b.height<=1);
   for(const x of [0,1])for(const y of [0,1]){
    t+=.04;sampleTip(input(x,y),t*1000);
    const [a,v]=cursorAt(t*1000);
    assert(hypot(a-x*W,v-y*H)<.01)
   }
  }
  $('gain').value='120';$('gain').oninput();
  const seq=[];
  for(let i=0;i<240;i++){
   t+=1/30;const noisy=.5+.002*sin(i*2.1);
   sampleTip(input(noisy,.5),1000*t);
   if(i>=15)seq.push([noisy-.5,tip.x-.5]);
  }
  const rms=j=>sqrt(seq.reduce((total,item)=>total+item[j]*item[j],0)/seq.length);
  assert(rms(1)<rms(0)*.55);
  for(let fps of [15,24,30,60]){
   let worst=0,maxExtra=0;
   for(let i=0;i<fps;i++){
    t+=1/fps;const x=.1+.8*i/fps;
    sampleTip(input(x,.5),1000*t);const [xNow,yNow]=cursorAt(1000*t),[xMid,yMid]=cursorAt(1000*t+500/fps);
    worst=max(worst,abs(xNow/W-x));maxExtra=max(maxExtra,abs(xMid/W-x))
   }
   assert(worst<.002&&maxExtra<=.0191)
  }
  const p0=cursorAt(t*1000+125);assert(abs(p0[0]/W-tip.x)<.000001);
  clearPose();assert.equal(tip,null);
  beginRound();trace(.1*W,H*.4,true);t+=.03;trace(.8*W,H*.4,true);assert(hitStar(W*.45,H*.4,30));assert(!hitStar(W*.35,H*.1,30));
  let called=0,queue=null;
  const fakeHands=mockHand('point');
  video.readyState=3;video.requestVideoFrameCallback=cb=>{queue=cb;return 1};video.cancelVideoFrameCallback=()=>{queue=null};
  landmarker={detectForVideo:()=>{called++;return {landmarks:[fakeHands[0]],worldLandmarks:[fakeHands[1]]}},close(){}};
  cameraOn=true;scheduleVideoFrame(cameraId);
  for(let i=0;i<60;i++){assert(queue);queue(i*1000/60,{mediaTime:i/60});if(i%3===0)queue(i*1000/60,{mediaTime:i/60})}
  assert.equal(called,60);stopCamera();assert(!queue&&!cameraOn&&!landmarker);
  U=H*.68;cy=H*.46;C=cos(yaw);S=sin(yaw);
  function checkStates(...states){assert.deepStrictEqual(wishes.map(w=>w.phase).join(','),states.join(','))}
  function newSet(...lines){
   $('makeWish').click();assert(wishPanel.open&&!$('bottleStage').hidden);
   drawWish();$('uncork').click();assert(!wishForm.hidden);assert($('hang').disabled);
   for(const [i,line] of lines.entries()){
     if(i)$('another').click();
     const field=catalog.children[i].querySelector('textarea');
     field.value=line;field.oninput()
   }
   assert(!$('hang').disabled);wishForm.requestSubmit();assert(!wishPanel.open)
  }
  t+=2;clearPose();
  newSet('希望🌠','圣诞快乐','测试特殊字符 <script> & "');
  assert.equal(wishes[1].text,'圣诞快乐');checkStates('hung','hung','hung');
  t+=1.5;drawWish();assert(wishes.every(w=>!w.el.hidden));
  wishes[1].el.click();assert(wishPanel.open&&editing===wishes[1]);
  const el=catalog.children[0].querySelector('textarea');el.value='平安喜乐';el.oninput();
  send('open',8);checkStates('hung','hung','hung');wishForm.requestSubmit();assert.equal(wishes[1].text,'平安喜乐');
  send('fist',6);checkStates('hung','hung','hung');
  send('open',3);checkStates('hung','hung','hung');send('open',1);checkStates('dust','dust','dust');
  const firstDust=wishes[0].dustAt;
  send('open',6);assert.equal(firstDust,wishes[0].dustAt);
  $('reset').click();checkStates('dust','dust','dust');
  t+=.5;drawWish();send('fist',5);checkStates('gift','gift','gift');assert(wishes.every(w=>w.el.hidden));
  t+=2;drawWish();const dates=wishes.map(w=>w.giftAt).join(',');
  send('open',6);send('fist',6);assert.equal(dates,wishes.map(w=>w.giftAt).join(','));
  checkStates('gift','gift','gift');const used=wishes[1],countBefore=comets.length;
  used.el.click();checkStates('gift','gift');assert.equal($('blessing').textContent,'祝你梦想成真');assert(comets.length>countBefore);assert.equal(used.text,'');assert(!wishes.includes(used));
  const once=blessed;t+=.6;drawWish();used.el.click();assert.equal(once,blessed);
  newSet('另一份愿望');checkStates('gift','gift','hung');
  $('toggle').click();checkStates('gift','gift','dust');
  $('toggle').click();checkStates('gift','gift','gift');
  assert(wishes[2].giftAt-wishes[2].dustAt>.8);
  t+=3;drawWish();
  for(let item of [...wishes])item.el.click();
  assert.equal(wishes.length,0);assert.equal($('wishTargets').children.length,0);
  send('open',4);send('fist',4);assert.equal(wishes.length,0);
  clearPose();t+=1;auto=false;
  for (const pose of ['fist','open']){
   let samples=[];
   for(let y of [.76,.55,.39,.26]){
    for(let i=0;i<21;i++){applyHand(...mockHand(pose,.5,y));frame(10000+t*1000)}
    samples.push(base-U*.5*cos(pitch))
   }
   assert(samples.slice(1).every((v,i)=>v<samples[i]));
  }
  send('fist',6);
  t+=.95;newSet('一','二');t+=1.5;drawWish();send('open',6);checkStates('dust','dust');
  newSet('三');checkStates('dust','dust','hung');send('fist',6);checkStates('gift','gift','hung');
  send('open',8);checkStates('gift','gift','dust');send('fist',5);checkStates('gift','gift','gift');
  t+=2;drawWish();for(const item of [...wishes])item.el.click();assert.equal(wishes.length,0);
  $('makeWish').click();$('uncork').click();$('another').click();assert.equal(catalog.children.length,1);
  const blank=catalog.children[0].querySelector('textarea');blank.value='  ';blank.oninput();assert($('hang').disabled);
  blank.value='text';blank.oninput();$('another').click();assert.equal(catalog.children.length,2);catalog.children[1].querySelector('button').click();assert.equal(catalog.children.length,1);$('capWish').click();
  assert.equal(catalog.children.length,0);assert.equal(wishes.length,0);
};
