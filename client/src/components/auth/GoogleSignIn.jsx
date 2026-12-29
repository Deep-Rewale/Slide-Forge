import googleMark from '../../assets/google-g.png';
import Alert from '../ui/Alert.jsx';
import Spinner from '../ui/Spinner.jsx';

export default function GoogleSignIn({ flow }) {
  const { showGoogle, googleMessage, googleTone, google, pending } = flow;
  return (
    <>
      {googleMessage && <Alert tone={googleTone} className="mb-4">{googleMessage}</Alert>}
      {showGoogle && (
        <>
          <button type="button" className="auth-google-button motion-press"
            onClick={google} disabled={Boolean(pending)} aria-busy={pending === 'google'}>
            <span className="auth-google-mark"><img src={googleMark} alt="" width="20" height="20" /></span>
            <span>Continue with Google</span>
            {pending === 'google' && <span className="auth-google-progress" aria-hidden="true"><Spinner size="sm" tone="current" /></span>}
          </button>
          <span className="sr-only" role="status">{pending === 'google' ? 'Opening Google sign-in…' : ''}</span>
          <div className="auth-google-divider" aria-hidden="true">or</div>
        </>
      )}
    </>
  );
}
