import React, { useState } from 'react';
import { X, ChevronDown, ChevronUp, KeyRound } from 'lucide-react';
import { api } from '../api.js';

export function AddAccountModal({ onClose, onAdded, onNavigate }) {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [openFaq, setOpenFaq] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.addAccount(token);
      onAdded(data.account);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Add Discord Account</h2>
            <p className="modal-desc">Enter your Discord token.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Discord Token</label>
            <textarea
              className="textarea mono"
              placeholder="Enter your Discord token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              rows={4}
              required
            />
            {onNavigate && (
              <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <KeyRound size={13} color="#60a5fa" />
                <span>Don&apos;t got your token?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('token');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: '#60a5fa',
                    fontWeight: 600,
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    fontSize: 12.5,
                  }}
                >
                  Click here to get your token
                </button>
              </div>
            )}
          </div>

          <div className="accordion">
            <button
              type="button"
              className="accordion-trigger"
              onClick={() => setOpenFaq(openFaq === 'why' ? null : 'why')}
            >
              <span>Why do we need your token?</span>
              {openFaq === 'why' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {openFaq === 'why' && (
              <div className="accordion-body">
                Your token lets the local campaign engine verify your account via Discord&apos;s API
                and send messages to your chosen channels on schedule, with automatic rate-limit
                backoff and typing simulation.
              </div>
            )}
          </div>

          <div className="accordion">
            <button
              type="button"
              className="accordion-trigger"
              onClick={() => setOpenFaq(openFaq === 'how' ? null : 'how')}
            >
              <span>How do I get my token?</span>
              {openFaq === 'how' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {openFaq === 'how' && (
              <div className="accordion-body">
                Open Discord in your browser, press <span className="mono">F12</span> (DevTools) →
                Network tab → send a message or switch channels → click any{' '}
                <span className="mono">messages</span> or <span className="mono">@me</span> request →
                copy the <span className="mono">authorization</span> header value.
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading || !token.trim()}>
              {loading ? 'Verifying…' : 'Add Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
