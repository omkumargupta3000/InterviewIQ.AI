import React from 'react'
import femaleVideo from "../assets/videos/female-ai.mp4"
import Timer from './Timer'
import { motion as Motion } from "motion/react"
import { FaMicrophone, FaMicrophoneSlash } from "react-icons/fa";
import { useState } from 'react'
import { useRef } from 'react'
import { useEffect,useCallback } from 'react'
import axios from "axios"
import { ServerUrl } from '../config'
import { createInterviewMic, offlineRecognitionAvailability, installOfflineRecognition } from '../utils/interviewMic'

function Step2Interview({ interviewData, onFinish }) {
  const { interviewId, questions, userName } = interviewData;
  const [isIntroPhase,setIsIntroPhase]=useState(true);
  const [isMicOn,setIsMicOn]=useState(false);
  const [isAIPlaying,setIsAIPlaying]=useState(false);
  const [currentIndex,setCurrentIndex]=useState(0);
  const [answer,setAnswer]=useState("");
  const [submitted,setSubmitted]=useState(false);
  const [timeLeft,setTimeLeft]=useState(questions[0]?.timeLimit||60);
  const [isSubmitting,setIsSubmitting]=useState(false);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [subtitle,setSubtitle]=useState("");
  const [micError,setMicError]=useState("");
  const [offlinePack,setOfflinePack]=useState("unavailable");
  const [offlineEnabled,setOfflineEnabled]=useState(false);
  const [installingOffline,setInstallingOffline]=useState(false);
  const offlineActive=useRef(false),installRequest=useRef(0);
  const videoRef=useRef(null),recognitionRef=useRef(null),micWanted=useRef(false),busy=useRef(false),mounted=useRef(false);
  const currentQuestion=questions[currentIndex];
  const videoSource=femaleVideo;

  const stopMic=useCallback(()=>recognitionRef.current?.stop(),[]);
  const startMic=useCallback(()=>{if(micWanted.current)recognitionRef.current?.start()},[]);
  useEffect(()=>{
    mounted.current=true;
    recognitionRef.current=createInterviewMic(window,{
      onListening:setIsMicOn,
      onError:(message,code)=>{
        micWanted.current=false;setMicError(message);
        if(code==="network"&&!offlineActive.current){
          offlineRecognitionAvailability(window).then(status=>{if(mounted.current)setOfflinePack(status)});
        }
      },
      onTranscript:transcript=>setAnswer(prev=>(prev+" "+transcript).trim().slice(0,12000))
    });
    let active=true;
    // An already-installed language pack can be used without any download or remote service.
    offlineRecognitionAvailability(window).then(status=>{
      if(!active)return;
      setOfflinePack(status);
      if(status==="available" && !micWanted.current && recognitionRef.current){
        recognitionRef.current.useOffline();offlineActive.current=true;setOfflineEnabled(true);
      }
    });
    return ()=>{active=false;mounted.current=false;recognitionRef.current?.dispose();recognitionRef.current=null;window.speechSynthesis?.cancel()};
  },[]);

  const speakText=useCallback(text=>new Promise(resolve=>{
    if(!window.speechSynthesis||!text){resolve();return;}
    setSubtitle(text);
    const utterance=new SpeechSynthesisUtterance(text);
    const voices=window.speechSynthesis.getVoices();
    utterance.voice=voices.find(v=>/samantha|zira|female/i.test(v.name))||voices.find(v=>v.lang.startsWith("en"))||null;
    utterance.rate=.92;
    let ended=false;
    let watchdog;
    const finish=()=>{
      if(ended)return;ended=true;clearTimeout(watchdog);
      if(mounted.current){videoRef.current?.pause();if(videoRef.current)videoRef.current.currentTime=0;setIsAIPlaying(false);setSubtitle("")}
      resolve();
    };
    utterance.onstart=()=>{setIsAIPlaying(true);stopMic();videoRef.current?.play().catch(()=>{})};
    utterance.onend=finish;utterance.onerror=finish;
    // Some browsers require a user gesture before speech; text remains usable.
    watchdog=setTimeout(()=>{window.speechSynthesis.cancel();finish()},Math.min(60000,Math.max(12000,text.length*110)));
    try{window.speechSynthesis.speak(utterance)}catch{finish()}
  }),[stopMic]);

  useEffect(()=>{
    let active=true;
    // Run after effect setup so StrictMode cleanup cannot create duplicate narration.
    const task=setTimeout(async()=>{
      if(currentIndex===0){
        await speakText(`Hi ${userName}, welcome to your practice interview. Let's begin.`);
        if(!active)return;
      }
      if(!currentQuestion||!active)return;
      setIsIntroPhase(false);
      await speakText(currentQuestion.question);
      if(active){setReady(true);startMic()}
    },0);
    return ()=>{active=false;clearTimeout(task);stopMic();window.speechSynthesis?.cancel()};
  },[currentIndex,currentQuestion,speakText,startMic,stopMic,userName]);

  const toggleMic=()=>{
    setMicError("");
    if(!window.isSecureContext){setMicError("Microphone access requires HTTPS. Open the secure website or type your answer.");return}
    if(!recognitionRef.current){setMicError("Speech recognition is unavailable in this browser. Try Chrome or type your answer.");return}
    if(micWanted.current){micWanted.current=false;stopMic();return}
    micWanted.current=true;
    startMic();

  };

  const enableOfflineMic=async()=>{
    if(!recognitionRef.current||installingOffline||!ready||busy.current)return;
    const request=++installRequest.current;
    setInstallingOffline(true);setMicError("");micWanted.current=false;stopMic();
    // install() is invoked only by the explicit download button.
    const available=offlinePack==="available"||await installOfflineRecognition(window);
    if(!mounted.current||request!==installRequest.current)return;
    setInstallingOffline(false);
    if(!available){
      setMicError("The English speech pack could not be installed. Try again in Chrome or type your answer.");
      return;
    }
    recognitionRef.current.useOffline();offlineActive.current=true;setOfflineEnabled(true);setOfflinePack("available");
    micWanted.current=true;startMic();
  };

  const submitAnswer=useCallback(async()=>{
    if(busy.current||!ready||!currentQuestion||submitted||installingOffline)return;
    busy.current=true;setIsSubmitting(true);setError("");stopMic();
    try{
      await axios.post(ServerUrl+"/api/interview/submit-answer",{interviewId,questionIndex:currentIndex,answer,timeTaken:Math.max(0,currentQuestion.timeLimit-timeLeft)},{withCredentials:true});
      setSubmitted(true);
      if(currentIndex+1<questions.length){
        setReady(false);setSubmitted(false);setAnswer("");setTimeLeft(questions[currentIndex+1].timeLimit);setCurrentIndex(currentIndex+1);
      }else{
        try{
          const result=await axios.post(ServerUrl+"/api/interview/finish",{interviewId},{withCredentials:true});onFinish(result.data);
        }catch(err){setError(err.response?.data?.message||"Could not finish the interview. Please retry.")}
      }
    }catch(err){micWanted.current=false;setError(err.response?.data?.message||"Could not evaluate the answer. Please retry.")}
    finally{busy.current=false;setIsSubmitting(false)}
  },[answer,currentIndex,currentQuestion,submitted,interviewId,ready,stopMic,timeLeft,questions,onFinish,installingOffline]);

  useEffect(()=>{
    if(!ready||isSubmitting||submitted||installingOffline)return;
    const timer=setInterval(()=>setTimeLeft(t=>Math.max(0,t-1)),1000);
    return ()=>clearInterval(timer);
  },[ready,isSubmitting,submitted,installingOffline]);
  useEffect(()=>{
    if(!ready||timeLeft!==0||isSubmitting||submitted||error||installingOffline)return;
    const task=setTimeout(()=>submitAnswer(),0);
    return ()=>clearTimeout(task);
  },[ready,timeLeft,isSubmitting,submitted,error,submitAnswer,installingOffline]);

  const handleNext=async()=>{
    if(busy.current||!submitted)return;
    if(currentIndex+1>=questions.length){
      busy.current=true;setIsSubmitting(true);stopMic();setError("");
      try{
        const result=await axios.post(ServerUrl+"/api/interview/finish",{interviewId},{withCredentials:true});onFinish(result.data);
      }catch(err){setError(err.response?.data?.message||"Couldn't finish. Please retry.")}
      finally{busy.current=false;setIsSubmitting(false)}
      return;
    }
    setReady(false);setSubmitted(false);setAnswer("");setError("");
    setTimeLeft(questions[currentIndex+1].timeLimit);setCurrentIndex(currentIndex+1);
  };

  return (
    <div className='min-h-screen bg-linear-to-br from-emerald-50 via-white to-teal-100 flex items-center justify-center p-4 sm:p-6'>
      <div className='w-full max-w-350 min-h-[80vh] bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col lg:flex-row overflow-hidden'>

        {/* video section */}
        <div className='w-full lg:w-[35%] bg-white flex flex-col items-center p-6 space-y-6 border-r border-gray-200'>
          <div className='w-full max-w-md rounded-2xl overflow-hidden shadow-xl'>
            <video
              src={videoSource}
              key={videoSource}
              ref={videoRef}
              muted
              playsInline
              preload="auto"
              className="w-full h-auto object-cover"
            />
          </div>

          {/* subtitle */}
          {subtitle && (
            <div className='w-full max-w-md bg-gray-50 border border-gray-200 rounded-xl p-4 shadow-sm'>
              <p className='text-gray-700 text-sm sm:text-base font-medium text-center leading-relaxed'>{subtitle}</p>
            </div>
          )}


          {/* timer Area */}
          <div className='w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-md p-6 space-y-5'>
            <div className='flex justify-between items-center'>
              <span className='text-sm text-gray-500'>
                Interview Status
              </span>
              {isAIPlaying && <span className='text-sm font-semibold text-emerald-600'>
                {isAIPlaying ? "AI Speaking" : ""}
              </span>}
            </div>

            <div className="h-px bg-gray-200"></div>

            <div className='flex justify-center'>

              <Timer timeLeft={timeLeft} totalTime={currentQuestion?.timeLimit} />
            </div>

            <div className="h-px bg-gray-200"></div>

            <div className='grid grid-cols-2 gap-6 text-center'>
              <div>
                <span className='text-2xl font-bold text-emerald-600'>{currentIndex + 1}</span>
                <span className='text-xs text-gray-400'>Current Questions</span>
              </div>

              <div>
                <span className='text-2xl font-bold text-emerald-600'>{questions.length}</span>
                <span className='text-xs text-gray-400'>Total Questions</span>
              </div>
            </div>


          </div>
        </div>

        {/* Text section */}

        <div className='flex-1 flex flex-col p-4 sm:p-6 md:p-8 relative'>
          <h2 className='text-xl sm:text-2xl font-bold text-emerald-600 mb-6'>
            AI Smart Interview
          </h2>


          {!isIntroPhase && (<div className='relative mb-6 bg-gray-50 p-4 sm:p-6 rounded-2xl border border-gray-200 shadow-sm'>
            <p className='text-xs sm:text-sm text-gray-400 mb-2'>
              Question {currentIndex + 1} of {questions.length}
            </p>

            <div className='text-base sm:text-lg font-semibold text-gray-800 leading-relaxed '>{currentQuestion?.question}</div>
          </div>)
          }
          {error&&<p role="alert" className="text-red-700 mb-3">{error}</p>}
          {micError&&<p role="alert" className="text-sm text-red-700 mb-3">{micError}</p>}
          {micError&&!offlineEnabled&&offlinePack!=="unavailable"&&<div className="mb-3 text-sm">
            <button type="button" onClick={enableOfflineMic} disabled={!ready||isSubmitting||submitted||installingOffline}
              className="border border-emerald-600 text-emerald-700 px-3 py-2 rounded-lg font-semibold">
              {offlinePack==="available"?"Use offline microphone":"Enable offline recognition"}
            </button>
            <p className="text-xs text-gray-500 mt-1">Your browser may download an English speech pack. Voice recognition then runs on your device.</p>
          </div>}
          {installingOffline&&<div className="text-sm text-emerald-700 mb-3"><p role="status">Preparing the English speech pack…</p>
            <button type="button" className="underline" onClick={()=>{installRequest.current++;setInstallingOffline(false)}}>Continue typing instead</button>
          </div>}
          <p className="text-xs text-gray-500 mb-3">{offlineEnabled?"Offline microphone enabled. Recognized text is used for interview feedback.":"Speak or type your answer. Voice input may use your browser’s online speech recognition service."}</p>
          <textarea
            placeholder="Type your answer here..."
            disabled={!ready||isSubmitting||!!submitted}
            maxLength={12000}
            onChange={(e) => setAnswer(e.target.value)}
            value={answer}
            className="flex-1 bg-gray-100 p-4 sm:p-6 rounded-2xl resize-none outline-none border border-gray-200 focus:ring-2 focus:ring-emerald-500 transition text-gray-800" />


         {!submitted ? ( <div className='flex items-center gap-4 mt-6'>
            <Motion.button
              onClick={toggleMic}
              aria-label={isMicOn?"Stop microphone":"Start microphone"}
              title={isMicOn?"Stop microphone":"Start microphone"}
              disabled={!ready||isAIPlaying||isSubmitting||installingOffline}
              whileTap={{ scale: 0.9 }}
              className='w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center rounded-full bg-black text-white shadow-lg'>
              {isMicOn ? <FaMicrophone size={20} /> : <FaMicrophoneSlash size={20}/>}
            </Motion.button>

            <Motion.button
            onClick={submitAnswer}
            disabled={isSubmitting||!ready||isAIPlaying||installingOffline}
              whileTap={{ scale: 0.95 }}
              className='flex-1 bg-gradient-to-r from-emerald-600 to-teal-500 text-white py-3 sm:py-4 rounded-2xl shadow-lg hover:opacity-90 transition font-semibold disabled:bg-gray-500'>
              {isSubmitting?"Submitting...":"Submit Answer"}

            </Motion.button>

          </div>):(
            <button onClick={handleNext} disabled={isSubmitting}
              className='mt-6 w-full bg-gradient-to-r from-emerald-600 to-teal-500 text-white py-3 rounded-xl shadow-md hover:opacity-90 transition'>
              {isSubmitting?"Finishing...":"Retry finishing interview"}
            </button>
          )}
        </div>
      </div>

    </div>
  )
}

export default Step2Interview
