import React from 'react'
import femaleVideo from "../assets/videos/female-ai.mp4"
import Timer from './Timer'
import { FaMicrophone, FaMicrophoneSlash } from "react-icons/fa";
import { useState } from 'react'
import { useRef } from 'react'
import { useEffect,useCallback } from 'react'
import axios from "axios"
import { ServerUrl } from '../config'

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

  return <main className="iq-workspace">
    <header className="iq-workspace-title">
      <strong>InterviewIQ.AI / Practice session</strong>
      <span>Question {currentIndex + 1} of {questions.length}</span>
    </header>
    <div className="iq-workspace-grid">
      <section className="iq-question">
        <p className="iq-eyebrow">{isIntroPhase ? "Preparing interview" : "Question "+(currentIndex+1)}</p>
        {!isIntroPhase && <h1>{currentQuestion?.question}</h1>}
        {error && <p role="alert" className="iq-error">{error}</p>}
        <label htmlFor="answer">Your response</label>
        <textarea id="answer" placeholder="Type your answer here…" disabled={!ready||isSubmitting||!!feedback}
          maxLength={12000} onChange={e=>setAnswer(e.target.value)} value={answer}/>
        <p className="iq-note">Microphone is optional; your browser may use an online speech recognition service. Scores assess the transcript only.</p>
        {!feedback ? <div className="iq-action-row">
          <button className="iq-secondary" aria-pressed={isMicOn} onClick={toggleMic}>{isMicOn?<FaMicrophone size={16}/>:<FaMicrophoneSlash size={16}/>}<span className="ml-2">{isMicOn?"Mic on":"Mic off"}</span></button>
          <button className="iq-primary" onClick={submitAnswer} disabled={isSubmitting||!ready||isAIPlaying}>{isSubmitting?"Submitting…":"Submit answer"}</button>
        </div> : <div className="mt-5 border-t border-gray-200 pt-4">
          {score!==null && <h2 className="text-lg font-semibold mb-2">Question score: {score}/10</h2>}
          <p className="text-sm mb-3">{feedback}</p>
          {grading && <div className="iq-criteria"><p className="font-semibold text-sm py-2">Content {grading.content}/8 · Clarity {grading.clarity}/1 · Structure {grading.structure}/1</p>{grading.criteria.map((c,i)=><div key={i}><div className="flex justify-between gap-3"><strong>{c.criterion}</strong><span>{c.marks}/{c.max}</span></div><p>{c.reason}</p>{c.evidence&&<p>Evidence: "{c.evidence}"</p>}</div>)}</div>}
          <button className="iq-primary mt-4" onClick={handleNext} disabled={isSubmitting||isAIPlaying}>{currentIndex+1===questions.length?"Finish interview":"Next question"}</button>
        </div>}
      </section>
      <aside className="iq-side">
        <h2>Interview status</h2>
        <video src={videoSource} key={videoSource} ref={videoRef} muted playsInline preload="auto" />
        {subtitle && <p className="iq-note">{subtitle}</p>}
        <p className="iq-note">{isAIPlaying?"Interviewer speaking":ready?"Ready":"Preparing question"}</p>
        <div className="flex justify-center mt-3"><Timer timeLeft={timeLeft} totalTime={currentQuestion?.timeLimit}/></div>
        <p className="iq-note text-center">Question timer</p>
      </aside>
    </div>
  </main>
}
export default Step2Interview
