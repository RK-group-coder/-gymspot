import React, { useState, useMemo } from 'react';
import { TAIWAN_DISTRICTS } from '../utils/geo';

export default function CoachOnboardingModal({ isOpen, email = '', initialName = '', onComplete }) {
  const cities = useMemo(() => Object.keys(TAIWAN_DISTRICTS || {}), []);
  const [name, setName] = useState(initialName || '');
  const [gender, setGender] = useState('男');
  const [city, setCity] = useState(() => cities[0] || '台北市');
  const districts = useMemo(() => TAIWAN_DISTRICTS[city] || [], [city]);
  const [district, setDistrict] = useState(() => (TAIWAN_DISTRICTS[cities[0] || '台北市'] || [])[0] || '大安區');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [certsText, setCertsText] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !city || !district || !phone.trim()) {
      setError('請填寫所有必填欄位（真實姓名、常駐教學地點、聯絡電話）');
      return;
    }

    setSubmitting(true);
    try {
      const certs = certsText
        .split(/[\n,、]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await onComplete({
        name: name.trim(),
        gender,
        location: `${city}${district}`,
        phone: phone.trim(),
        email: email.trim(),
        instagram: instagram.trim(),
        certifications: certs
      });
    } catch (err) {
      setError(err?.message || '儲存失敗，請稍後再試');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = {
    width: '100%',
    background: '#0a0d14',
    border: '1px solid #263042',
    borderRadius: '8px',
    padding: '10px 12px',
    color: '#f8fafc',
    fontSize: '14px',
    outline: 'none'
  };

  const labelStyle = {
    display: 'block',
    fontSize: '12.5px',
    fontWeight: 700,
    color: '#cbd5e1',
    marginBottom: '6px'
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0,0,0,0.84)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: '460px',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#000000',
          border: '1px solid #262626',
          borderRadius: '14px',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 900, color: '#f8fafc' }}>
          歡迎加入 GYMspot｜完善教練資料
        </h2>
        <p style={{ margin: 0, fontSize: '12.5px', color: '#94a3b8', lineHeight: 1.5 }}>
          首次使用 Google 登入需填寫基本資料。未來預約場館時，系統將自動帶出您的資料給場館方確認。
        </p>

        {error && (
          <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5', fontSize: '12.5px', fontWeight: 600 }}>
            {error}
          </div>
        )}

        <div>
          <label style={labelStyle}>Gmail 帳號（自動帶入）</label>
          <input type="email" value={email} readOnly style={{ ...inputStyle, color: '#94a3b8', background: '#07090e', cursor: 'not-allowed' }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
          <div>
            <label style={labelStyle}>真實姓名 <span style={{ color: '#f87171' }}>*</span></label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="請填寫真實姓名" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>性別 <span style={{ color: '#f87171' }}>*</span></label>
            <select value={gender} onChange={(e) => setGender(e.target.value)} style={inputStyle}>
              <option value="男">男</option>
              <option value="女">女</option>
              <option value="其他">其他</option>
            </select>
          </div>
        </div>

        <div>
          <label style={labelStyle}>常駐教學地點 <span style={{ color: '#f87171' }}>*</span></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <select
              value={city}
              onChange={(e) => {
                const nextCity = e.target.value;
                setCity(nextCity);
                const list = TAIWAN_DISTRICTS[nextCity] || [];
                setDistrict(list[0] || '');
              }}
              style={inputStyle}
            >
              {cities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              style={inputStyle}
            >
              {districts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label style={labelStyle}>聯絡電話 <span style={{ color: '#f87171' }}>*</span></label>
          <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0912-345-678" style={inputStyle} />
        </div>

        <div>
          <label style={labelStyle}>IG 帳號（選填）</label>
          <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@your_instagram" style={inputStyle} />
        </div>

        <div>
          <label style={labelStyle}>專業證照（選填，多張可用逗號或換行分隔）</label>
          <textarea rows={2} value={certsText} onChange={(e) => setCertsText(e.target.value)} placeholder="例如：ACE-CPT, NSCA-CSCS, CPR+AED" style={{ ...inputStyle, resize: 'vertical' }} />
        </div>

        <button
          type="submit"
          disabled={submitting}
          style={{
            width: '100%',
            padding: '12px',
            borderRadius: '8px',
            border: 'none',
            background: '#b4ff04',
            color: '#000000',
            fontSize: '14.5px',
            fontWeight: 900,
            cursor: submitting ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            marginTop: '4px'
          }}
        >
          {submitting ? '儲存資料中...' : '完成並開始使用'}
        </button>
      </form>
    </div>
  );
}

