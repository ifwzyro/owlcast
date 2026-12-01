import React, { useState } from 'react';
import { X, ChevronDown, ChevronUp, Plus, Trash2, HelpCircle } from 'lucide-react';
import { api } from '../api.js';

export function CreateCampaignModal({ accounts, initialCampaign = null, onClose, onCreated }) {
  const isEdit = Boolean(initialCampaign);

  const [name, setName] = useState(initialCampaign?.name || '');
  const [accountId, setAccountId] = useState(
    initialCampaign?.accountId || accounts[0]?.id || ''
  );
  const [contentMode, setContentMode] = useState(initialCampaign?.contentMode || 'rotation');
  const [messages, setMessages] = useState(
    initialCampaign?.messages?.length ? initialCampaign.messages : ['']
  );
  const [delayValue, setDelayValue] = useState(initialCampaign?.delayValue ?? 1);
  const [delayUnit, setDelayUnit] = useState(initialCampaign?.delayUnit || 'minutes');
  const [dailyWindowEnabled, setDailyWindowEnabled] = useState(
    Boolean(initialCampaign?.dailyWindowEnabled)
  );
  const [windowStart, setWindowStart] = useState(initialCampaign?.windowStart || '09:00');
  const [windowEnd, setWindowEnd] = useState(initialCampaign?.windowEnd || '22:00');
  const [channelsText, setChannelsText] = useState(
    initialCampaign?.targetChannels?.join('\n') || ''
  );
  const [dmWebhookUrl, setDmWebhookUrl] = useState(initialCampaign?.dmWebhookUrl || '');
  const [showWebhookHelp, setShowWebhookHelp] = useState(false);

  const [showChannelHelp, setShowChannelHelp] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [jitterPercent, setJitterPercent] = useState(initialCampaign?.jitterPercent ?? 20);
  const [typingSimulation, setTypingSimulation] = useState(
    initialCampaign ? Boolean(initialCampaign.typingSimulation) : true
  );
  const [autoPauseOnError, setAutoPauseOnError] = useState(
    initialCampaign ? Boolean(initialCampaign.autoPauseOnError) : true
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const parsedChannels = channelsText
    .split(/\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  function updateMessage(idx, val) {
    setMessages((prev) => prev.map((m, i) => (i === idx ? val.slice(0, 2000) : m)));
  }

  function addMessageSlot() {
    if (messages.length < 10) {
      setMessages((prev) => [...prev, '']);
    }
  }

  function removeMessageSlot(idx) {
    if (messages.length > 1) {
      setMessages((prev) => prev.filter((_, i) => i !== idx));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const payload = {
      name,
      accountId,
      deliveryMode: 'message',
      contentMode,
      messages,
      delayValue: Number(delayValue) || 1,
      delayUnit,
      jitterPercent,
      typingSimulation,
      autoPauseOnError,
      dailyWindowEnabled,
      windowStart,
      windowEnd,
      targetChannels: parsedChannels,
      dmWebhookUrl: dmWebhookUrl.trim(),
      startImmediately: true,
    };
    try {
      const data = isEdit
        ? await api.editCampaign(initialCampaign.id, payload)
        : await api.createCampaign(payload);
      onCreated(data.campaign);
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
            <h2 className="modal-title">{isEdit ? 'Edit Campaign' : 'Create Campaign'}</h2>
            <p className="modal-desc">Configure when and what this campaign will send.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Campaign Name</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Ad Campaign"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Discord Account</label>
              <select
                className="select"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
              >
                {accounts.length === 0 ? (
                  <option value="">None (add an account first)</option>
                ) : (
                  accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.globalName || acc.username} (@{acc.username})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="form-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <label className="form-label">Message Content</label>
              <div className="segmented" style={{ width: 180 }}>
                <button
                  type="button"
                  className={`segmented-btn ${contentMode === 'rotation' ? 'active' : ''}`}
                  onClick={() => setContentMode('rotation')}
                >
                  Rotation
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${contentMode === 'sequence' ? 'active' : ''}`}
                  onClick={() => setContentMode('sequence')}
                >
                  Sequence
                </button>
              </div>
            </div>

            {messages.map((msg, idx) => (
              <div key={idx} style={{ marginTop: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 4,
                  }}
                >
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Message {idx + 1}
                  </span>
                  {messages.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => removeMessageSlot(idx)}
                      style={{ padding: '2px 7px' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <textarea
                  className="textarea"
                  placeholder="Message content"
                  value={msg}
                  onChange={(e) => updateMessage(idx, e.target.value)}
                  required={idx === 0}
                />
                <div
                  style={{
                    textAlign: 'right',
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    marginTop: 4,
                  }}
                >
                  {msg.length} / 2000
                </div>
              </div>
            ))}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={addMessageSlot}
              style={{ alignSelf: 'flex-start', marginTop: 6 }}
            >
              <Plus size={13} />
              Add Message Variation
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">Delay between runs</label>
            <div className="form-row">
              <input
                type="number"
                min={1}
                className="input"
                value={delayValue}
                onChange={(e) => setDelayValue(e.target.value)}
              />
              <select
                className="select"
                value={delayUnit}
                onChange={(e) => setDelayUnit(e.target.value)}
              >
                <option value="seconds">Seconds</option>
                <option value="minutes">Minutes</option>
                <option value="hours">Hours</option>
              </select>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <span className="form-label">Daily send window</span>
            <label className="switch">
              <input
                type="checkbox"
                checked={dailyWindowEnabled}
                onChange={(e) => setDailyWindowEnabled(e.target.checked)}
              />
              <span className="slider" />
            </label>
          </div>

          {dailyWindowEnabled && (
            <div className="form-row" style={{ marginBottom: 14 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Start Time</label>
                <input
                  type="time"
                  className="input"
                  value={windowStart}
                  onChange={(e) => setWindowStart(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">End Time</label>
                <input
                  type="time"
                  className="input"
                  value={windowEnd}
                  onChange={(e) => setWindowEnd(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <label className="form-label">Target Channels</label>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {parsedChannels.length}/10
              </span>
            </div>
            <textarea
              className="textarea mono"
              placeholder="Paste channel IDs (one per line)..."
              value={channelsText}
              onChange={(e) => setChannelsText(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label className="form-label">DM Logging — Discord Webhook URL (optional)</label>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22, borderRadius: '999px' }}
                onClick={() => setShowWebhookHelp(true)}
                title="How to create a Discord Webhook URL"
                aria-label="How to create a Discord Webhook URL"
              >
                <HelpCircle size={13} />
              </button>
            </div>
            <input
              type="url"
              className="input mono"
              placeholder="https://discord.com/api/webhooks/... (leave empty to skip)"
              value={dmWebhookUrl}
              onChange={(e) => setDmWebhookUrl(e.target.value)}
            />
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Forwards all DMs &amp; direct @user pings in servers (ignores @here / @everyone) to
              your webhook.
            </span>
          </div>

          <div className="accordion">
            <button
              type="button"
              className="accordion-trigger"
              onClick={() => setShowChannelHelp(!showChannelHelp)}
            >
              <span>How do I get channel IDs?</span>
              {showChannelHelp ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showChannelHelp && (
              <div className="accordion-body">
                In Discord: User Settings → Advanced → enable <strong>Developer Mode</strong>. Then
                right-click any channel and select <strong>Copy Channel ID</strong>.
              </div>
            )}
          </div>

          <div className="accordion">
            <button
              type="button"
              className="accordion-trigger"
              onClick={() => setShowAdvanced(!showAdvanced)}
            >
              <span>Advanced Settings (Account Safety)</span>
              {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showAdvanced && (
              <div className="accordion-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: 4 }}>
                    Random Interval Jitter ({jitterPercent}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={jitterPercent}
                    onChange={(e) => setJitterPercent(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Randomizes delay so sends never look robotic.
                  </span>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>Simulate typing indicator before sending</span>
                  <input
                    type="checkbox"
                    checked={typingSimulation}
                    onChange={(e) => setTypingSimulation(e.target.checked)}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>Auto-pause on 401 / captcha challenge</span>
                  <input
                    type="checkbox"
                    checked={autoPauseOnError}
                    onChange={(e) => setAutoPauseOnError(e.target.checked)}
                  />
                </label>
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || accounts.length === 0}
            >
              {loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Campaign'}
            </button>
          </div>
        </form>

        {showWebhookHelp && (
          <div className="modal-backdrop" onClick={() => setShowWebhookHelp(false)}>
            <div
              className="modal-panel"
              style={{ maxWidth: 440 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <h3 className="modal-title">How to Create a Discord Webhook</h3>
                  <p className="modal-desc">Takes 15 seconds in any Discord server you own.</p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowWebhookHelp(false)}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: 20,
                  color: 'var(--text-secondary)',
                  fontSize: 13.5,
                  lineHeight: 1.75,
                }}
              >
                <li>Open your Discord server (or create a private server for logs).</li>
                <li>
                  Right-click the channel you want logs sent to → <strong>Edit Channel</strong>.
                </li>
                <li>
                  Go to <strong>Integrations → Webhooks → New Webhook</strong>.
                </li>
                <li>
                  Click <strong>Copy Webhook URL</strong> and paste it into the DM Logging field.
                </li>
              </ol>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setShowWebhookHelp(false)}
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
