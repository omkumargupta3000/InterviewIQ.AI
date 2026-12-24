import {createInterviewMic,offlineRecognitionAvailability,installOfflineRecognition} from "./utils/interviewMic";
const status=document.getElementById("status"),enable=document.getElementById("enable"),listen=document.getElementById("listen"),stop=document.getElementById("stop"),transcript=document.getElementById("transcript");
const mic=createInterviewMic(window,{
 onListening(active){listen.disabled=active;stop.disabled=!active;if(active)status.textContent="Listening locally. Speak a short sentence.";},
 onError(message){status.textContent=message;listen.disabled=false;stop.disabled=true;},
 onTranscript(text){transcript.value=(transcript.value+" "+text).trim();}
});
async function check(){
 if(!window.isSecureContext||!mic){status.textContent="This browser does not support the offline microphone test. Open this page directly in a recent version of Chrome.";return;}
 const state=await offlineRecognitionAvailability(window);
 if(state==="available"){mic.useOffline();enable.disabled=true;listen.disabled=false;status.textContent="English offline recognition is ready. Press Start microphone test when you are ready.";}
 else if(state==="downloadable"||state==="downloading"){enable.disabled=false;listen.disabled=true;status.textContent="The browser needs its English language pack. Press Enable offline recognition to download it.";}
 else{enable.disabled=true;listen.disabled=true;status.textContent="Offline recognition is unavailable here. Try a recent Chrome browser, or type your interview answers.";}
}
enable.addEventListener("click",async()=>{
 enable.disabled=true;status.textContent="Preparing the English speech pack…";
 if(await installOfflineRecognition(window)){await check();}
 else{enable.disabled=false;status.textContent="The language pack could not be installed. Check your connection and try again.";}
});
listen.addEventListener("click",()=>{transcript.value="";listen.disabled=true;status.textContent="Starting microphone…";mic.start();});
stop.addEventListener("click",()=>{mic.stop();status.textContent="Microphone stopped. Check your transcript above.";listen.disabled=false;stop.disabled=true;});
window.addEventListener("pagehide",()=>mic?.dispose());
check();
