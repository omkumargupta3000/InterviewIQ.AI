import test from 'node:test';
import assert from 'node:assert/strict';
import { createInterviewMic } from '../src/utils/interviewMic.js';
function fixture() {
  let instance, pending;
  const logs = [], transcripts = [], errors = [];
  class Recognition {
    starts = 0;
    constructor() { instance = this; }
    start() { this.starts++; }
    abort() { this.onend(); }
  }
  const browser = {
    webkitSpeechRecognition: Recognition,
    setTimeout(fn) { pending = fn; return 1; },
    clearTimeout() { pending = undefined; }
  };
  const callbacks = { onListening: value=>logs.push(value), onError: error=>errors.push(error), onTranscript: text=>transcripts.push(text) };
  const mic = createInterviewMic(browser, callbacks);
  return { mic, instance, logs, transcripts, errors, callbacks, tick:()=>pending?.() };
}
test('unsupported browser preserves typed-answer fallback',()=>{
  assert.equal(createInterviewMic({},fixture().callbacks),null);
});
test('microphone reports actual start, collects final speech and restarts after silence',()=>{
  const {mic,instance,logs,transcripts,tick}=fixture();
  mic.start(); assert.equal(instance.starts,1); assert.deepEqual(logs,[]);
  instance.onstart(); assert.deepEqual(logs,[true]);
  const result = [{transcript:"an answer"}]; result.isFinal = true;
  instance.onresult({resultIndex:0,results:[result]}); assert.deepEqual(transcripts,["an answer"]);
  instance.onerror({error:"no-speech"}); instance.onend();tick();assert.equal(instance.starts,2);
  instance.onstart();mic.stop();tick();assert.equal(instance.starts,2);assert.equal(logs.at(-1),false);
});
test('permission denied surfaces guidance without retrying',()=>{
  const {mic,instance,errors,tick}=fixture();
  mic.start();instance.onerror({error:"not-allowed"});instance.onend();tick();
  assert.match(errors[0],/permission was denied/);assert.equal(instance.starts,1);
});
test('network and input-device errors remain actionable',()=>{
  const {mic,instance,errors}=fixture();
  mic.start();instance.onerror({error:"network"});instance.onend();
  assert.match(errors[0],/service is unavailable/);
  mic.start();instance.onerror({error:"audio-capture"});instance.onend();
  assert.match(errors[1],/No accessible microphone/);
});
test('disposing stops recognition and prevents further transcription/restarts',()=>{
 const {mic,instance,transcripts,tick}=fixture();
 mic.start();instance.onstart();mic.dispose();instance.onend();tick();
 assert.equal(instance.starts,1);
 const result=[{transcript:"ignore"}];result.isFinal=true;
 instance.onresult({resultIndex:0,results:[result]});assert.deepEqual(transcripts,[]);
});

test('local language pack status is detected without installing anything',async()=>{
 const {offlineRecognitionAvailability,installOfflineRecognition}=await import('../src/utils/interviewMic.js');
 let installs=0;
 class LocalRecognition {
   get processLocally(){return false}
   static async available(options){assert.equal(options.processLocally,true);assert.deepEqual(options.langs,["en-US"]);return "downloadable";}
   static async install(options){assert.equal(options.processLocally,true);installs++;return true;}
 }
 const browser={SpeechRecognition:LocalRecognition};
 assert.equal(await offlineRecognitionAvailability(browser),"downloadable");assert.equal(installs,0);
 assert.equal(await installOfflineRecognition(browser),true);assert.equal(installs,1);
 assert.equal(await offlineRecognitionAvailability({}),"unavailable");
 assert.equal(await installOfflineRecognition({}),false);
});
test('configured offline recognition uses only local processing after online error',async()=>{
 let instance;
 class Recognition {
   constructor(){this.processLocally=false;instance=this;}
   start(){this.onstart()}
   abort(){this.onend()}
 }
 const errors=[];
 const mic=createInterviewMic({SpeechRecognition:Recognition,clearTimeout(){},setTimeout(fn){fn()}},{
   onListening(){},onError:(message,code)=>errors.push(code),onTranscript(){}
 });
 mic.start();assert.equal(instance.processLocally,false);
 instance.onerror({error:"network"});instance.onend();assert.deepEqual(errors,["network"]);
 mic.useOffline();mic.start();assert.equal(instance.processLocally,true);
 mic.stop();
});
