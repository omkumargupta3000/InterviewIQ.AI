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
import { BsArrowRight } from 'react-icons/bs'

function Step2Interview({ interviewData, onFinish }) {
  const { interviewId, questions, userName } = interviewData;
  const [isIntroPhase,setIsIntroPhase]=useState(true);
  const [isMicOn,setIsMicOn]=useState(false);
  const [isAIPlaying,setIsAIPlaying]=useState(false);
  const [currentIndex,setCurrentIndex]=useState(0);
  const [answer,setAnswer]=useState("");
  const [feedback,setFeedback]=useState("");
  const [score,setScore]=useState(null);
  const [grading,setGrading]=useState(null);
  const [timeLeft,setTimeLeft]=useState(questions[0]?.timeLimit||60);
  const [isSubmitting,setIsSubmitting]=useState(false);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [subtitle,setSubtitle]=useState("");
  const videoRef=useRef(null),recognitionRef=useRef(null),micWanted=useRef(false),busy=useRef(false),mounted=useRef(false);
  const currentQuestion=questions[currentIndex];
  const videoSource=femaleVideo;

  const stopMic=useCallback(()=>{try{recognitionRef.current?.stop()}catch{/* already stopped */}},[]);
  const startMic=useCallback(()=>{if(micWanted.current)try{recognitionRef.current?.start()}catch{/* browser may already be listening */}},[]);
  useEffect(()=>{
    mounted.current=true;
    const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(SpeechRecognition){
      const recognition=new SpeechRecognition();
      recognition.lang="en-US";recognition.continuous=true;recognition.interimResults=false;
      recognition.onresult=event=>{
        for(let i=event.resultIndex;i<event.results.length;i++)if(event.results[i].isFinal)setAnswer(prev=>(prev+" "+event.results[i][0].transcript).slice(0,12000));
      };
      recognition.onerror=()=>{micWanted.current=false;setIsMicOn(false)};
      recognitionRef.current=recognition;
    }
    return ()=>{mounted.current=false;recognitionRef.current?.abort();recognitionRef.current=null;window.speechSynthesis?.cancel()};
  },[]);

  const speakText=useCallback(text=>new Promise(resolve=>{
    if(!window.speechSynthesis||!text){resolve();return;}
    setSubtitle(text);
    const utterance=new SpeechSynthesisUtterance(text);
    const voices=window.speechSynthesis.getVoices();
    utterance.voice=voices.find(v=>/samantha|zira|female/i.test(v.name))||voices.find(v=>v.lang.startsWith("en"))||null;
    utterance.rate=.92;
    const finish=()=>{
      if(mounted.current){videoRef.current?.pause();if(videoRef.current)videoRef.current.currentTime=0;setIsAIPlaying(false);setSubtitle("")}
      resolve();
    };
    utterance.onstart=()=>{setIsAIPlaying(true);stopMic();videoRef.current?.play().catch(()=>{})};
    utterance.onend=finish;utterance.onerror=finish;
    window.speechSynthesis.speak(utterance);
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
    if(!recognitionRef.current){setError("Speech recognition is unavailable in this browser. Type your answer instead.");return}
    micWanted.current=!micWanted.current;setIsMicOn(micWanted.current);
    if(micWanted.current&&ready&&!isAIPlaying&&!feedback)startMic();else stopMic();
  };

  const submitAnswer=useCallback(async()=>{
    if(busy.current||!ready||!currentQuestion||feedback)return;
    busy.current=true;setIsSubmitting(true);setError("");stopMic();
    try{
      const result=await axios.post(ServerUrl+"/api/interview/submit-answer",{interviewId,questionIndex:currentIndex,answer,timeTaken:Math.max(0,currentQuestion.timeLimit-timeLeft)},{withCredentials:true});
      setFeedback(result.data.feedback);setScore(typeof result.data.score==="number"?result.data.score:null);setGrading(result.data.grading||null);await speakText(result.data.feedback);
    }catch(err){setError(err.response?.data?.message||"Could not evaluate the answer. Please retry.")}
    finally{busy.current=false;setIsSubmitting(false)}
  },[answer,currentIndex,currentQuestion,feedback,interviewId,ready,speakText,stopMic,timeLeft]);

  useEffect(()=>{
    if(!ready||isSubmitting||feedback)return;
    const timer=setInterval(()=>setTimeLeft(t=>Math.max(0,t-1)),1000);
    return ()=>clearInterval(timer);
  },[ready,isSubmitting,feedback]);
  useEffect(()=>{
    if(!ready||timeLeft!==0||isSubmitting||feedback||error)return;
    const task=setTimeout(()=>submitAnswer(),0);
    return ()=>clearTimeout(task);
  },[ready,timeLeft,isSubmitting,feedback,error,submitAnswer]);

  const handleNext=async()=>{
    if(busy.current||!feedback)return;
    if(currentIndex+1>=questions.length){
      busy.current=true;setIsSubmitting(true);stopMic();setError("");
      try{
        const result=await axios.post(ServerUrl+"/api/interview/finish",{interviewId},{withCredentials:true});onFinish(result.data);
      }catch(err){setError(err.response?.data?.message||"Couldn't finish. Please retry.")}
      finally{busy.current=false;setIsSubmitting(false)}
      return;
    }
    setReady(false);setFeedback("");setScore(null);setGrading(null);setAnswer("");setError("");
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
          <p className="text-xs text-gray-500 mb-3">Microphone is optional; your browser may use an online speech recognition service. Scores assess the transcript only.</p>
          <textarea
            placeholder="Type your answer here..."
            disabled={!ready||isSubmitting||!!feedback}
            maxLength={12000}
            onChange={(e) => setAnswer(e.target.value)}
            value={answer}
            className="flex-1 bg-gray-100 p-4 sm:p-6 rounded-2xl resize-none outline-none border border-gray-200 focus:ring-2 focus:ring-emerald-500 transition text-gray-800" />


         {!feedback ? ( <div className='flex items-center gap-4 mt-6'>
            <Motion.button
              onClick={toggleMic}
              whileTap={{ scale: 0.9 }}
              className='w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center rounded-full bg-black text-white shadow-lg'>
              {isMicOn ? <FaMicrophone size={20} /> : <FaMicrophoneSlash size={20}/>}
            </Motion.button>

            <Motion.button
            onClick={submitAnswer}
            disabled={isSubmitting||!ready||isAIPlaying}
              whileTap={{ scale: 0.95 }}
              className='flex-1 bg-gradient-to-r from-emerald-600 to-teal-500 text-white py-3 sm:py-4 rounded-2xl shadow-lg hover:opacity-90 transition font-semibold disabled:bg-gray-500'>
              {isSubmitting?"Submitting...":"Submit Answer"}

            </Motion.button>

          </div>):(
            <Motion.div
             initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            className='mt-6 bg-emerald-50 border border-emerald-200 p-5 rounded-2xl shadow-sm'>
              {score!==null&&<p className="text-lg font-bold mb-2">Score: {score}/10</p>}
              <p className='text-emerald-700 font-medium mb-4'>{feedback}</p>
              {grading&&<div className="text-xs text-gray-700 mb-4 space-y-2"><p className="font-semibold">Content {grading.content}/8 · Clarity {grading.clarity}/1 · Structure {grading.structure}/1</p>{grading.criteria.map((c,i)=><div key={i} className="border-t pt-2"><div className="flex justify-between gap-3"><strong>{c.criterion}</strong><span>{c.marks}/{c.max}</span></div><p>{c.reason}</p>{c.evidence&&<p className="italic">Evidence: "{c.evidence}"</p>}</div>)}</div>}

              <button
              onClick={handleNext}
              disabled={isSubmitting||isAIPlaying}

               className='w-full bg-gradient-to-r from-emerald-600 to-teal-500 text-white py-3 rounded-xl shadow-md hover:opacity-90 transition flex items-center justify-center gap-1'>
                {currentIndex+1===questions.length?"Finish interview":"Next Question"} <BsArrowRight size={18}/>
              </button>

            </Motion.div>
          )}
        </div>
      </div>

    </div>
  )
}

export default Step2Interview
