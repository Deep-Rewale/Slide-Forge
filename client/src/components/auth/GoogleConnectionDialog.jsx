import { useEffect, useId, useRef, useState } from 'react';
import { confirmGoogleLink, googleLinkStatus, startGoogleLink } from '../../services/auth.service.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import PasswordField from '../ui/PasswordField.jsx';

const callbackMessages = {
  invalid: 'This Google connection attempt expired or could not be verified. Start again.',
  cancelled: 'You cancelled the Google connection. Your account was not changed.',
  unavailable: 'Google connection is temporarily unavailable. Please try again.',
  sign_in_required: 'Sign out, then sign back in with your SlideForge password to connect Google.',
  already_linked: 'A Google account is already connected to this SlideForge account.',
  email_mismatch: 'Choose the Google account with the same verified email as your SlideForge account.',
  link_conflict: 'This Google account could not be connected. It may already be connected to another account.',
};

export default function GoogleConnectionDialog({ callbackResult, onClose }) {
  const title = useId();
  const dialog = useRef(null);
  const action = useRef(null);
  const redirectRequest = useRef(null);
  const [operation, setOperation] = useState(null);
  const [account, setAccount] = useState(null);
  const [reload, setReload] = useState(0);
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState(() => Object.hasOwn(callbackMessages, callbackResult)
    ? { text: callbackMessages[callbackResult], tone: callbackResult === 'cancelled' ? 'info' : 'error' } : null);
  const closeButton = useRef(null);
  const heading = useRef(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node.open) node.showModal();
    closeButton.current.focus();
    function restore(event) {
      if (event.persisted) {
        action.current = null;
        setOperation(null);
        setPassword('');
        refresh();
      }
    }
    window.addEventListener('pageshow', restore);
    return () => {
      redirectRequest.current?.abort();
      window.removeEventListener('pageshow', restore);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    googleLinkStatus(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status === 'pending' && (!result.tag || !result.email)) {
        setAccount({ status: 'eligible' });
        setNotice({ tone: 'error', text: 'The pending Google account could not be verified. Start the connection again.' });
        return;
      }
      setAccount(result);
      if (reload === 0 && callbackResult === 'pending' && result.status === 'eligible') {
        setNotice({ tone: 'error', text: 'This Google confirmation expired. Start the connection again.' });
      }
    }).catch((error) => {
      if (controller.signal.aborted || error.status === 401) return;
      setAccount({ status: error.status === 404 ? 'disabled' : 'error' });
    });
    return () => controller.abort();
  }, [callbackResult, reload]);

  function begin(operationName) {
    if (action.current) return false;
    action.current = operationName;
    setOperation(operationName);
    setNotice(null);
    return true;
  }

  function finish() {
    action.current = null;
    setOperation(null);
  }

  function refresh() {
    setAccount(null);
    setReload((value) => value + 1);
  }

  async function connect() {
    if (!begin('connect')) return;
    const controller = new AbortController();
    redirectRequest.current = controller;
    try {
      await startGoogleLink(controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      setNotice({ tone: 'error', text: error.status === 503 ? callbackMessages.unavailable : error.message });
      if ([403, 404, 409].includes(error.status)) refresh();
      finish();
    } finally {
      redirectRequest.current = null;
    }
  }

  async function confirm(event) {
    event.preventDefault();
    if (!password || account?.status !== 'pending' || !begin('confirm')) return;
    try {
      const result = await confirmGoogleLink(password, account.tag);
      setAccount(result);
      setNotice({ tone: 'success', text: 'Google is now connected. You can use Google or your SlideForge password to sign in.' });
    } catch (error) {
      const text = error.status === 412
        ? 'This confirmation changed. Review the Google email before trying again.'
        : error.status === 409 ? 'This confirmation is no longer available. If Google is still disconnected, start again.'
          : error.status === 503 ? 'SlideForge could not verify the connection. Check the current status before trying again.'
            : error.message;
      setNotice({ tone: 'error', text });
      if (error.status !== 429) refresh();
    } finally {
      setPassword('');
      finish();
      heading.current?.focus();
    }
  }

  return (
    <dialog ref={dialog} className="studio-google-dialog" aria-labelledby={title} onClose={onClose}
      onCancel={(event) => { if (action.current) event.preventDefault(); }}>
      <div className="studio-google-dialog-header">
        <div>
          <p className="studio-label">Account settings</p>
          <h2 id={title} ref={heading} tabIndex={-1}>Google connection</h2>
        </div>
        <Button ref={closeButton} variant="ghost" size="sm" disabled={Boolean(operation)}
          onClick={() => dialog.current.close()}>Close</Button>
      </div>
      <div className="studio-google-dialog-body" aria-busy={!account || Boolean(operation)}>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        {!account && <p className="text-sm text-ink-500" role="status">Checking Google connection…</p>}
        {account?.status === 'disabled' && <p className="text-sm text-ink-500">Google connection is currently unavailable.</p>}
        {account?.status === 'error' && (
          <Alert tone="error">Could not check Google connection. <button className="font-semibold underline" onClick={refresh}>Try again</button></Alert>
        )}
        {account?.status === 'linked' && (
          <div className="studio-google-connection">
            <p className="font-semibold text-success-600">Connected</p>
            {notice?.tone !== 'success' && <p className="text-sm text-ink-500">You can sign in to this SlideForge account with Google.</p>}
          </div>
        )}
        {['eligible', 'sign_in_required'].includes(account?.status) && (
          <div className="studio-google-connection">
            <p className="font-semibold">Not connected</p>
            {account.status === 'eligible' ? (
              <>
                <p className="text-sm text-ink-500">Connect the verified Google account that uses your SlideForge email.</p>
                <Button variant="secondary" loading={operation === 'connect'} onClick={connect}>
                  {operation === 'connect' ? 'Opening Google…' : 'Connect Google'}
                </Button>
              </>
            ) : <p className="text-sm text-ink-500">{callbackMessages.sign_in_required}</p>}
          </div>
        )}
        {account?.status === 'pending' && (
          <form className="studio-google-connection" onSubmit={confirm}>
            <p className="font-semibold">Confirm Google connection</p>
            <p className="text-sm text-ink-500">
              Verified Google email
              <strong className="mt-0.5 block wrap-anywhere text-ink-900">{account.email}</strong>
            </p>
            <p className="text-sm text-ink-500">Enter your current SlideForge password to allow this Google account to sign in.</p>
            <PasswordField label="Current SlideForge password" autoComplete="current-password" maxLength={128}
              value={password} onChange={(event) => setPassword(event.target.value)} disabled={Boolean(operation)} required />
            <Button type="submit" loading={operation === 'confirm'} disabled={!password}>
              {operation === 'confirm' ? 'Connecting…' : 'Confirm connection'}
            </Button>
          </form>
        )}
      </div>
    </dialog>
  );
}
