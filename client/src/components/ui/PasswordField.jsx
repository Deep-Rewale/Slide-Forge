import { useState } from 'react';
import Input from './Input.jsx';
import StudioIcon from './StudioIcon.jsx';

export default function PasswordField({ disabled, label = 'Password', ...props }) {
  const [visible, setVisible] = useState(false);

  return (
    <Input {...props} label={label} name="password" type={visible ? 'text' : 'password'}
      disabled={disabled} className="auth-password-input" endAction={
        <button type="button" className="auth-password-toggle" disabled={disabled}
          aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
          <StudioIcon name={visible ? 'eyeOff' : 'eye'} />
        </button>
      } />
  );
}
