import { useDispatch, useSelector } from 'react-redux'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { ServerUrl } from '../config'
import { setUserData } from '../redux/userSlice'
import AuthModel from './AuthModel'

function Navbar() {
  const {userData} = useSelector(state => state.user)
  const [showCreditPopup, setShowCreditPopup] = useState(false)
  const [showUserPopup, setShowUserPopup] = useState(false)
  const [showAuth, setShowAuth] = useState(false)
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const handleLogout = async () => {
    try {
      await axios.post(ServerUrl + '/api/auth/logout', {}, {withCredentials:true})
      dispatch(setUserData(null))
      setShowCreditPopup(false)
      setShowUserPopup(false)
      navigate('/')
    } catch (error) { console.log(error) }
  }
  const open = path => userData ? navigate(path) : setShowAuth(true)
  return <header className="iq-header">
    <div className="iq-header-inner">
      <Link to="/" className="iq-brand"><span>IQ</span>InterviewIQ.AI</Link>
      <nav className="iq-nav" aria-label="Main navigation">
        <button onClick={() => open('/interview')}>Practice</button>
        <button onClick={() => open('/history')}>History</button>
        <a href="/demo/index.html">Demo</a>
      </nav>
      <div className="iq-account">
        {!userData ? <button className="iq-secondary" onClick={() => setShowAuth(true)}>Sign in</button> :
          <>
            <div className="iq-menu-anchor"><button className="iq-secondary" aria-expanded={showCreditPopup} onClick={() => {setShowCreditPopup(!showCreditPopup);setShowUserPopup(false)}}>{userData.credits || 0} credits</button>
              {showCreditPopup && <div className="iq-menu"><p>Need more interview credits?</p><button onClick={() => navigate('/pricing')}>Buy credits</button></div>}</div>
            <div className="iq-menu-anchor"><button className="iq-secondary" aria-label="Account" aria-expanded={showUserPopup} onClick={() => {setShowUserPopup(!showUserPopup);setShowCreditPopup(false)}}>{userData.name?.slice(0,1).toUpperCase() || 'Account'}</button>
              {showUserPopup && <div className="iq-menu"><p>{userData.name}</p><button onClick={() => navigate('/history')}>Interview history</button><button onClick={handleLogout}>Log out</button></div>}</div>
          </>
        }
      </div>
    </div>
    {showAuth && <AuthModel onClose={() => setShowAuth(false)}/>}
  </header>
}
export default Navbar
