import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import AuthModel from '../components/AuthModel'

const workflow = [
  ['01', 'Set up the interview', 'Choose a role, experience and question type. A résumé is optional.'],
  ['02', 'Answer five questions', 'Use the question timer and type your response or opt into speech transcription.'],
  ['03', 'Review feedback', 'See criterion-level marks, evidence, reference answers and your session report.'],
]

function Home() {
  const {userData} = useSelector(state => state.user)
  const navigate = useNavigate()
  const [showAuth, setShowAuth] = useState(false)
  const open = path => userData ? navigate(path) : setShowAuth(true)

  return <div className="iq-shell">
    <Navbar />
    <main className="iq-home">
      <section className="iq-intro">
        <div>
          <p className="iq-eyebrow">Interview preparation</p>
          <h1>Prepare for your next technical or HR interview.</h1>
          <p className="iq-lead">Run a structured five-question interview and get a report that explains how each response was graded.</p>
          <div className="iq-action-row">
            <button className="iq-primary" onClick={() => open('/interview')}>Start interview</button>
            <a className="iq-secondary" href="/demo/index.html">Try public demo</a>
          </div>
          <p className="iq-note">The sample demo requires no account and makes no live AI calls. Real sessions use credits.</p>
          <button className="iq-text-button" onClick={() => open('/history')}>View interview history →</button>
        </div>
        <section className="iq-sample" aria-label="Illustration of an interview report">
          <div className="iq-sample-head"><span>Practice report</span><small>Illustrative example</small></div>
          <div className="iq-sample-body">
            <div className="iq-score-line"><span>Example question score</span><strong>8.0 <small>/10</small></strong></div>
            <p className="iq-sample-question">Explain atomicity in a database transaction.</p>
            <table aria-label="Example rubric breakdown"><thead><tr><th>Criterion</th><th>Marks</th></tr></thead>
            <tbody><tr><td>All-or-nothing transaction</td><td>3 / 3</td></tr><tr><td>Rollback on failure</td><td>3 / 3</td></tr><tr><td>Transfer example</td><td>0 / 2</td></tr><tr><td>Clarity and structure</td><td>2 / 2</td></tr></tbody></table>
            <p className="iq-note">Marks are assigned against a fixed rubric; each awarded concept needs answer evidence.</p>
          </div>
        </section>
      </section>
      <section className="iq-workflow">
        <h2>How a session works</h2>
        <ol>{workflow.map(([step,title,description]) => <li key={step}><span>{step}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol>
      </section>
      <section className="iq-feature-row">
        <div><h2>Technical interviews</h2><p>Practice role-based questions on skills, projects and technical fundamentals.</p></div>
        <div><h2>HR interviews</h2><p>Work on concise responses to behavioral and role-related questions.</p></div>
        <div><h2>Session reports</h2><p>Review question-level feedback and export practice reports as PDFs.</p></div>
      </section>
    </main>
    {showAuth && <AuthModel onClose={() => setShowAuth(false)} />}
    <Footer />
  </div>
}
export default Home
