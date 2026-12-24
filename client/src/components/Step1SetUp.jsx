import React from 'react'
import { useState } from 'react';
import axios from "axios"
import { ServerUrl } from '../config';
import { useDispatch, useSelector } from 'react-redux';
import { setUserData } from '../redux/userSlice';
function Step1SetUp({ onStart }) {
    const {userData}= useSelector((state)=>state.user)
    const dispatch = useDispatch()
    const [role, setRole] = useState("");
    const [experience, setExperience] = useState("");
    const [mode, setMode] = useState("Technical");
    const [resumeFile, setResumeFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const [errorText,setErrorText]=useState("");
    const [projects, setProjects] = useState([]);
    const [skills, setSkills] = useState([]);
    const [resumeText, setResumeText] = useState("");
    const [analysisDone, setAnalysisDone] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);


    const handleUploadResume = async () => {
        if (!resumeFile || analyzing) return;
        setAnalyzing(true);setErrorText("")

        const formdata = new FormData()
        formdata.append("resume", resumeFile)

        try {
            const result = await axios.post(ServerUrl + "/api/interview/resume", formdata, { withCredentials: true })



            setRole(result.data.role || "");
            setExperience(result.data.experience || "");
            setProjects(result.data.projects || []);
            setSkills(result.data.skills || []);
            setResumeText(result.data.resumeText || "");
            setAnalysisDone(true);

            setAnalyzing(false);

        } catch (error) {
            setErrorText(error.response?.data?.message||"Could not complete the request. Please retry.")
            setAnalyzing(false);
        }
    }

    const handleStart = async () => {
        if(loading)return;setLoading(true);setErrorText("")
        try {
           const result = await axios.post(ServerUrl + "/api/interview/generate-questions" , {role, experience, mode , resumeText, projects, skills } , {withCredentials:true})

           if(userData){
            dispatch(setUserData({...userData , credits:result.data.creditsLeft}))
           }
           setLoading(false)
           onStart(result.data)

        } catch (error) {
            setErrorText(error.response?.data?.message||"Could not complete the request. Please retry.")
            setLoading(false)
        }
    }
    return <main className="iq-setup">
      <a href="/" className="iq-text-button">← Home</a>
      <p className="iq-eyebrow">Practice / Setup</p>
      <h1>Set up your interview</h1>
      <p className="iq-note">Choose a role, experience and interview mode. The real session uses credits and an AI-generated question set.</p>
      <div className="iq-setup-form">
        {errorText && <p role="alert" className="iq-error">{errorText}</p>}
        <label className="iq-field">Role<input type="text" placeholder="e.g. Software developer" value={role} onChange={e=>setRole(e.target.value)}/></label>
        <label className="iq-field">Experience<input type="text" placeholder="e.g. Final-year student" value={experience} onChange={e=>setExperience(e.target.value)}/></label>
        <label className="iq-field">Interview mode<select value={mode} onChange={e=>setMode(e.target.value)}><option value="Technical">Technical interview</option><option value="HR">HR interview</option></select></label>
        <section className="iq-upload">
          <h2 className="font-semibold text-sm">Résumé (optional)</h2>
          <p className="iq-note">Extracted text is sent to OpenRouter for interview preparation. Remove private identifiers and confidential information before uploading.</p>
          {!analysisDone ? <>
            <input type="file" accept="application/pdf" aria-label="Résumé PDF" onChange={e=>setResumeFile(e.target.files[0])}/>
            {resumeFile && <button className="iq-secondary" onClick={handleUploadResume} disabled={analyzing}>{analyzing?"Analyzing…":"Analyze résumé"}</button>}
          </> : <>
            <p className="text-sm font-semibold">Analysis complete</p>
            {!!projects.length && <p className="iq-note">Projects: {projects.join(", ")}</p>}
            {!!skills.length && <p className="iq-note">Skills: {skills.join(", ")}</p>}
          </>}
        </section>
        <div className="iq-action-row">
          <button className="iq-primary" onClick={handleStart} disabled={!role || !experience || loading || analyzing}>{loading?"Starting…":"Start interview"}</button>
          <a href="/demo/index.html" className="iq-secondary">Try demo instead</a>
        </div>
      </div>
    </main>
}
export default Step1SetUp
