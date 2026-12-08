import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Send,
  Calendar,
  Copy,
  Check,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { uploadGymImageToStorage } from '../lib/imageStorage';
import { generateIg45PosterFile } from '../utils/igPosterGenerator';

const LOCAL_POSTS_KEY = 'gymspot_social_posts_v1';

export default function AdminSocialCenter({ applications = [] }) {
  const approvedGyms = useMemo(
    () => applications.filter((a) => a.status === 'approved'),
    [applications]
  );

  const availableCities = useMemo(() => {
    const set = new Set(approvedGyms.map((g) => g.city).filter(Boolean));
    return Array.from(set);
  }, [approvedGyms]);

  // API readiness status
  const [apiStatus, setApiStatus] = useState({
    checked: false,
    geminiConfigured: false,
    igConfigured: false,
    threadsConfigured: false
  });
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  // Generator controls
  const [leftTab, setLeftTab] = useState('gym'); // 'gym' | 'ai_image'
  const [mode, setMode] = useState('gym_spotlight'); // gym_spotlight | custom
  const [selectedGymId, setSelectedGymId] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [tone, setTone] = useState('energetic'); // energetic | casual | professional
  const [customTopic, setCustomTopic] = useState('');
  const [imagePrompt, setImagePrompt] = useState('');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);

  // Draft content
  const [imageUrl, setImageUrl] = useState('');
  const [customUploadedPhotos, setCustomUploadedPhotos] = useState([]);
  const [orderedPhotos, setOrderedPhotos] = useState([]);
  const dragThumbIdxRef = React.useRef(null);
  const [useIgPosterFrame, setUseIgPosterFrame] = useState(true);
  const [igCaption, setIgCaption] = useState('');
  const [threadsText, setThreadsText] = useState('');
  const [postToIg, setPostToIg] = useState(true);
  const [postToThreads, setPostToThreads] = useState(true);
  const [scheduledDate, setScheduledDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });

  // UI states
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isUploadingImg, setIsUploadingImg] = useState(false);
  const [cropState, setCropState] = useState(null); // { dataUrl, fileName, zoom, offsetX, offsetY }
  const cropDragRef = React.useRef(null);
  const [copiedField, setCopiedField] = useState('');
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'info', text }

  // Queue / History
  const [posts, setPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const dragPayloadRef = React.useRef(null);

  const selectedGym = useMemo(
    () => approvedGyms.find((g) => g.id === selectedGymId) || approvedGyms[0] || null,
    [approvedGyms, selectedGymId]
  );

  // Initialize default gym & city
  useEffect(() => {
    if (!selectedGymId && approvedGyms.length > 0) {
      setSelectedGymId(approvedGyms[0].id);
      if (approvedGyms[0].coverImage && !imageUrl) {
        setImageUrl(approvedGyms[0].coverImage);
      }
    }
    if (!selectedCity && availableCities.length > 0) {
      setSelectedCity(availableCities[0]);
    }
  }, [approvedGyms, availableCities]);

  // Sync image when changing selected gym
  useEffect(() => {
    if (mode === 'gym_spotlight' && selectedGym?.coverImage) {
      setImageUrl(selectedGym.coverImage);
    }
  }, [selectedGym?.id, mode]);

  // Check API status & load posts
  useEffect(() => {
    fetch('/api/social-publish')
      .then((r) => (r.ok && (r.headers.get('content-type') || '').includes('application/json') ? r.json() : null))
      .then((data) => {
        if (data) {
          setApiStatus({ checked: true, ...data });
        } else {
          setApiStatus((prev) => ({ ...prev, checked: true }));
        }
      })
      .catch(() => setApiStatus((prev) => ({ ...prev, checked: true })));

    loadPosts();
  }, []);

  const loadPosts = async () => {
    setLoadingPosts(true);
    try {
      const { data, error } = await supabase
        .from('social_posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30);
      if (!error && Array.isArray(data)) {
        setPosts(data);
        setLoadingPosts(false);
        return;
      }
    } catch {}
    // Fallback to localStorage if social_posts table not created yet
    try {
      const raw = localStorage.getItem(LOCAL_POSTS_KEY);
      if (raw) setPosts(JSON.parse(raw));
    } catch {}
    setLoadingPosts(false);
  };

  const buildLocalFallbackCopy = () => {
    if (mode === 'gym_spotlight' && selectedGym) {
      const rate = selectedGym.hourlyRate || selectedGym.pricing?.hourlyRate || 200;
      return {
        igCaption: `自由教練找場地不再碰壁！🔥\n今天帶大家看這間位在【${selectedGym.city}${selectedGym.district}】的寶藏場租健身房——「${selectedGym.name}」！\n\n✅ 公開透明場租：NT$ ${rate} / 小時（免綁長約）\n✅ 地點方便：${selectedGym.address || `${selectedGym.city}${selectedGym.district}`}\n✅ 特色亮點：${selectedGym.gymIntro || '空間寬敞、自由重量與器械齊全，一對一教學超順手'}\n\n想直接看這週還有哪些空檔時段？\n點擊主頁連結立即預約 👉 gymspot.space\n\n#自由教練 #健身房場租 #一對一教練 #${selectedGym.city}健身房 #${selectedGym.district}健身 #肌動組 #GYMspot #健身教學`,
        threadsText: `在${selectedGym.city}${selectedGym.district}跑課的自由教練有去過「${selectedGym.name}」嗎？\n\n每小時只要 NT$${rate}、免綁長約，線上直接看空檔就能預約。\n\n大家平常挑場租健身房，最在意的是價格、器材還是交通位置？\n\n看完整場館地圖 👉 gymspot.space`
      };
    }
    if (mode === 'city_roundup') {
      const cityGyms = approvedGyms.filter((g) => !selectedCity || g.city === selectedCity);
      const list = cityGyms
        .slice(0, 5)
        .map((g) => `📍 ${g.name}（${g.district}）— NT$${g.hourlyRate || 200}/時`)
        .join('\n');
      return {
        igCaption: `【${selectedCity || '全台'}自由教練場租懶人包】建議先收藏！📌\n還在一個一個私訊問場租價錢嗎？肌動組 GYMspot 幫你全部整理好了：\n\n${list || '📍 全台多間精選場租健身房 NT$150/時起'}\n\n不用綁月費、價格 100% 公開透明，打開地圖就能線上預約未來 7 天時段！\n👉 立即查看：gymspot.space\n\n#自由教練 #健身房場租 #${selectedCity || '台灣'}健身房 #肌動組 #GYMspot`,
        threadsText: `整理了${selectedCity || '全台'}免綁約的場租健身房，每小時 NT$150 起就能帶學生上課，不用再一間一間私訊問空檔了。\n\n自由教練們目前最希望我們再多開發哪個縣市的合作場館？留言許願 👇\ngymspot.space`
      };
    }
    return {
      igCaption: `自由教練最常踩的場租地雷，你中了幾個？💡\n\n${customTopic || '1️⃣ 綁長約壓力大，淡季固定成本吃掉利潤\n2️⃣ 額外收學員人頭費，報價不好跟學生解釋\n3️⃣ 臨時要改時間找不到空檔'}\n\n用 肌動組 GYMspot，全台合作場租健身房價格透明、單次線上預約，讓你專心把課教好！\n👉 立即體驗：gymspot.space\n\n#自由教練 #健身教練 #健身房場租 #肌動組 #GYMspot`,
      threadsText: `${customTopic || '當自由教練之後才發現，找一個「免綁約、價格透明、學生來上課不尷尬」的場地有多重要。'}\n\n你們現在大概都花多少時間在跟場館約時間？\n好奇大家怎麼安排跑課動線 👇\ngymspot.space`
    };
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/social-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          tone,
          gym: selectedGym,
          gyms: approvedGyms.filter((g) => !selectedCity || g.city === selectedCity),
          city: selectedCity,
          customTopic
        })
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        setIgCaption(data.igCaption || '');
        setThreadsText(data.threadsText || '');
        setFeedback({ type: 'success', text: '✨ Gemini AI 已生成 IG 與 Threads 專屬文案！' });
      } else {
        const errData = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
        const fallback = buildLocalFallbackCopy();
        setIgCaption(fallback.igCaption);
        setThreadsText(fallback.threadsText);
        setFeedback({
          type: 'info',
          text: errData?.error
            ? `${errData.error}（已先套用內建模板供預覽微調）`
            : '本機預覽模式：已用內建模板產生文案（部屬至 Vercel 並填入 GEMINI_API_KEY 後將啟用 Gemini AI 生成）。'
        });
      }
    } catch {
      const fallback = buildLocalFallbackCopy();
      setIgCaption(fallback.igCaption);
      setThreadsText(fallback.threadsText);
      setFeedback({ type: 'info', text: '已先套用內建模板產生文案，可直接微調使用。' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateAiImage = async () => {
    if (!imagePrompt.trim()) {
      setFeedback({ type: 'error', text: '請先輸入圖片提示詞！' });
      return;
    }
    setIsGeneratingImage(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/social-generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imagePrompt })
      });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        const errData = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
        setFeedback({
          type: 'error',
          text: errData?.error || '圖片生成失敗（請確認已部屬至 Vercel 並設定 GEMINI_API_KEY）。'
        });
        return;
      }
      const data = await res.json();
      if (!data?.dataUrl) {
        setFeedback({ type: 'error', text: 'AI 未回傳圖片，請換個提示詞再試一次。' });
        return;
      }

      // Convert dataUrl to File and upload to Supabase Storage for public IG/Threads URL
      const blobRes = await fetch(data.dataUrl);
      const blob = await blobRes.blob();
      const file = new File([blob], `ai-gen-${Date.now()}.png`, { type: blob.type || 'image/png' });
      const publicUrl = await uploadGymImageToStorage(file, 'social-ai', 1350, 0.9);
      setImageUrl(publicUrl || data.dataUrl);
      setUseIgPosterFrame(false);
      setFeedback({ type: 'success', text: '🎨 AI 4:5 圖片已生成並上傳至 Storage！' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'AI 圖片生成發生錯誤' });
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleUploadCustomImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result) {
        setCropState({
          dataUrl: reader.result,
          fileName: file.name || 'upload.jpg',
          zoom: 1,
          offsetX: 0,
          offsetY: 0
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConfirmCropUpload = async () => {
    if (!cropState?.dataUrl) return;
    setIsUploadingImg(true);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = cropState.dataUrl;
      });

      const W = 1080;
      const H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);

      const baseScale = Math.min(W / img.width, H / img.height);
      const scale = baseScale * (cropState.zoom || 1);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (W - drawW) / 2 + (cropState.offsetX || 0) * (W / 320);
      const dy = (H - drawH) / 2 + (cropState.offsetY || 0) * (H / 400);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92));
      if (blob) {
        const file = new File([blob], `crop-4x5-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const url = await uploadGymImageToStorage(file, 'social', 1350, 0.92);
        if (url) {
          setImageUrl(url);
          setUseIgPosterFrame(false);
          setCustomUploadedPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]));
          setFeedback({ type: 'success', text: '✂️ 已裁切為 IG 4:5 比例並上傳至 Storage！' });
        }
      }
      setCropState(null);
    } catch {
      setFeedback({ type: 'error', text: '裁切上傳失敗，請換一張圖片再試。' });
    } finally {
      setIsUploadingImg(false);
    }
  };

  const savePostRecord = async (record) => {
    try {
      const { data, error } = await supabase
        .from('social_posts')
        .insert(record)
        .select()
        .single();
      if (!error && data) {
        setPosts((prev) => [data, ...prev]);
        return true;
      }
    } catch {}
    // Local fallback
    const localRecord = { id: `local-${Date.now()}`, created_at: new Date().toISOString(), ...record };
    setPosts((prev) => {
      const next = [localRecord, ...prev];
      try { localStorage.setItem(LOCAL_POSTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    return false;
  };

  const handlePublishNow = async () => {
    const platforms = [];
    if (postToIg) platforms.push('instagram');
    if (postToThreads) platforms.push('threads');
    if (platforms.length === 0) {
      setFeedback({ type: 'error', text: '請至少勾選一個發佈平台（IG 或 Threads）。' });
      return;
    }
    if (postToIg && (!imageUrl || !imageUrl.startsWith('http'))) {
      setFeedback({ type: 'error', text: 'Instagram 貼文必須選擇一張公開圖片（https://）。' });
      return;
    }

    setIsPublishing(true);
    setFeedback(null);
    try {
      // Process all photos in orderedPhotos: gym photos get 4:5 poster frame, custom uploaded photos stay as-is
      let finalImageUrl = imageUrl;
      let finalImageUrls = [];

      if (postToIg && leftTab === 'gym' && orderedPhotos.length > 0) {
        for (const photo of orderedPhotos.slice(0, 10)) {
          const isCustom = customUploadedPhotos.includes(photo);
          if (!isCustom && useIgPosterFrame) {
            try {
              const posterFile = await generateIg45PosterFile({
                imageUrl: photo,
                title: selectedGym ? selectedGym.name : '肌動組 GYMspot',
                subtitle: selectedGym
                  ? `${selectedGym.city || ''}${selectedGym.district || ''} · ${selectedGym.address || ''}`
                  : customTopic || '全台自由教練場租即時預約地圖',
                priceText: selectedGym
                  ? `NT$ ${selectedGym.hourlyRate || selectedGym.pricing?.hourlyRate || 200} / 小時`
                  : 'NT$ 150 起 / 小時'
              });
              if (posterFile) {
                const uploadedUrl = await uploadGymImageToStorage(posterFile, 'social-ig', 1350, 0.92);
                if (uploadedUrl && uploadedUrl.startsWith('http')) {
                  finalImageUrls.push(uploadedUrl);
                  continue;
                }
              }
            } catch (err) {
              console.warn('[GYMspot] 4:5 poster render fallback:', err);
            }
          }
          if (photo && photo.startsWith('http')) {
            finalImageUrls.push(photo);
          }
        }
        finalImageUrl = finalImageUrls[0] || imageUrl;
      } else {
        if (postToIg && useIgPosterFrame && imageUrl) {
          try {
            const posterFile = await generateIg45PosterFile({
              imageUrl,
              title: mode === 'gym_spotlight' && selectedGym ? selectedGym.name : '肌動組 GYMspot',
              subtitle:
                mode === 'gym_spotlight' && selectedGym
                  ? `${selectedGym.city || ''}${selectedGym.district || ''} · ${selectedGym.address || ''}`
                  : customTopic || '全台自由教練場租即時預約地圖',
              priceText:
                mode === 'gym_spotlight' && selectedGym
                  ? `NT$ ${selectedGym.hourlyRate || selectedGym.pricing?.hourlyRate || 200} / 小時`
                  : 'NT$ 150 起 / 小時'
            });
            if (posterFile) {
              const uploadedPosterUrl = await uploadGymImageToStorage(posterFile, 'social-ig', 1350, 0.92);
              if (uploadedPosterUrl && uploadedPosterUrl.startsWith('http')) {
                finalImageUrl = uploadedPosterUrl;
              }
            }
          } catch (err) {
            console.warn('[GYMspot] 4:5 poster render fallback to original image:', err);
          }
        }
        finalImageUrls = finalImageUrl && finalImageUrl.startsWith('http') ? [finalImageUrl] : [];
      }

      const res = await fetch('/api/social-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platforms,
          imageUrl: finalImageUrl,
          imageUrls: finalImageUrls,
          igCaption,
          threadsText
        })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        setFeedback({
          type: 'error',
          text: '請先部屬到 Vercel 並設定 IG / Threads Token 後再執行一鍵發佈（目前可使用複製按鈕手動貼上）。'
        });
        return;
      }
      const data = await res.json();
      const errors = Object.entries(data.results || {})
        .filter(([, r]) => !r.ok)
        .map(([k, r]) => `${k}: ${r.error}`)
        .join('｜');

      await savePostRecord({
        title: selectedGym?.name || customTopic || mode,
        platforms,
        image_url: imageUrl,
        ig_caption: igCaption,
        threads_text: threadsText,
        status: data.ok ? 'published' : 'failed',
        published_at: data.ok ? new Date().toISOString() : null,
        publish_result: data.results || {},
        error_message: errors || null
      });

      if (data.ok) {
        setFeedback({ type: 'success', text: `🚀 已成功發佈至 ${platforms.join(' + ')}！` });
      } else {
        setFeedback({ type: 'error', text: `部分或全部發佈失敗：${errors || data.error || '請確認 Token 設定'}` });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || '發佈連線失敗' });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSchedulePost = async () => {
    const platforms = [];
    if (postToIg) platforms.push('instagram');
    if (postToThreads) platforms.push('threads');
    if (platforms.length === 0) {
      setFeedback({ type: 'error', text: '請至少勾選一個平台。' });
      return;
    }
    if (!igCaption && !threadsText) {
      setFeedback({ type: 'error', text: '請先生成或輸入貼文內容。' });
      return;
    }

    const savedToDb = await savePostRecord({
      title: mode === 'gym_spotlight' ? (selectedGym?.name || '場館介紹') : (customTopic || mode),
      platforms,
      image_url: imageUrl,
      ig_caption: igCaption,
      threads_text: threadsText,
      status: 'scheduled',
      scheduled_at: new Date(`${scheduledDate}T19:00:00`).toISOString()
    });

    setFeedback({
      type: 'success',
      text: savedToDb
        ? `🗓️ 已排程於 ${scheduledDate} 19:00 自動發佈！`
        : '🗓️ 已暫存於本機排程清單（執行下方 SQL 建立 social_posts 資料表後即可啟用雲端自動發佈）。'
    });
  };

  const handleUpdatePostField = async (id, field, value) => {
    setPosts((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, [field]: value } : p));
      try { localStorage.setItem(LOCAL_POSTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    if (!String(id).startsWith('local-')) {
      try {
        await supabase.from('social_posts').update({ [field]: value }).eq('id', id);
      } catch {}
    }
  };

  const handleAddEmptyRow = async () => {
    await savePostRecord({
      title: '自訂排程貼文',
      platforms: ['instagram', 'threads'],
      image_url: '',
      threads_image_url: '',
      ig_caption: '',
      threads_text: '',
      status: 'scheduled',
      scheduled_at: new Date(`${scheduledDate}T19:00:00`).toISOString()
    });
  };

  const handleDropOnCell = (postId, targetField, e) => {
    e.preventDefault();
    try {
      const raw = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
      const payload = raw ? JSON.parse(raw) : dragPayloadRef.current;
      dragPayloadRef.current = null;
      if (!payload) return;
      if (payload.type === 'image' && (targetField === 'image_url' || targetField === 'threads_image_url')) {
        handleUpdatePostField(postId, targetField, payload.value);
      } else if (payload.type === 'igCaption' && targetField === 'ig_caption') {
        handleUpdatePostField(postId, 'ig_caption', payload.value);
      } else if (payload.type === 'threadsText' && targetField === 'threads_text') {
        handleUpdatePostField(postId, 'threads_text', payload.value);
      }
    } catch {
      if (dragPayloadRef.current) {
        const payload = dragPayloadRef.current;
        dragPayloadRef.current = null;
        if (payload.type === 'image' && (targetField === 'image_url' || targetField === 'threads_image_url')) {
          handleUpdatePostField(postId, targetField, payload.value);
        }
      }
    }
  };

  const handlePublishRow = async (post) => {
    const platforms = [];
    if (post.ig_caption || post.image_url) platforms.push('instagram');
    if (post.threads_text || post.threads_image_url) platforms.push('threads');
    if (platforms.length === 0) return;

    setIsPublishing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/social-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platforms,
          imageUrl: post.image_url || post.threads_image_url || '',
          igCaption: post.ig_caption || '',
          threadsText: post.threads_text || ''
        })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        setFeedback({ type: 'error', text: '請先部屬到 Vercel 並設定 IG / Threads Token 後再執行一鍵發佈。' });
        return;
      }
      const data = await res.json();
      const errors = Object.entries(data.results || {})
        .filter(([, r]) => !r.ok)
        .map(([k, r]) => `${k}: ${r.error}`)
        .join('｜');

      await handleUpdatePostField(post.id, 'status', data.ok ? 'published' : 'failed');
      if (errors) await handleUpdatePostField(post.id, 'error_message', errors);

      setFeedback({
        type: data.ok ? 'success' : 'error',
        text: data.ok ? '🚀 該列貼文已成功發佈！' : `發佈失敗：${errors || data.error}`
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || '發佈連線失敗' });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeletePost = async (id) => {
    setPosts((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try { localStorage.setItem(LOCAL_POSTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    if (!String(id).startsWith('local-')) {
      try {
        await supabase.from('social_posts').delete().eq('id', id);
      } catch {}
    }
  };

  const copyText = (field, text) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const gymPhotosPool = useMemo(() => {
    const list = [];
    if (selectedGym) {
      if (selectedGym.coverImage && selectedGym.coverImage.startsWith('http')) {
        list.push(selectedGym.coverImage);
      }
      if (Array.isArray(selectedGym.photos)) {
        selectedGym.photos.forEach((p) => {
          if (typeof p === 'string' && p.startsWith('http') && !list.includes(p)) list.push(p);
        });
      }
    }
    customUploadedPhotos.forEach((p) => {
      if (p && !list.includes(p)) list.push(p);
    });
    return list;
  }, [selectedGym, customUploadedPhotos]);

  useEffect(() => {
    setOrderedPhotos(gymPhotosPool);
  }, [gymPhotosPool]);

  const cardStyle = {
    background: '#111622',
    border: '1px solid #1f2937',
    borderRadius: '10px',
    padding: '18px'
  };

  const inputStyle = {
    width: '100%',
    background: '#0a0d14',
    border: '1px solid #263042',
    borderRadius: '8px',
    padding: '10px 12px',
    color: '#f8fafc',
    fontSize: '13.5px',
    outline: 'none'
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Top Status & Setup Guide Bar */}
      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={18} color="#b4ff04" />
              AI 社群自動發文中心（IG ＋ Threads）
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#94a3b8' }}>
              直接連動合作場館資料與 Storage 圖片，一鍵生成雙平台文案、立即發佈或每日定時自動排程。
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { label: 'Gemini AI', ok: apiStatus.geminiConfigured },
              { label: 'Instagram API', ok: apiStatus.igConfigured },
              { label: 'Threads API', ok: apiStatus.threadsConfigured }
            ].map((item) => (
              <span
                key={item.label}
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: item.ok ? 'rgba(180, 255, 4, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                  border: `1px solid ${item.ok ? 'rgba(180, 255, 4, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`,
                  color: item.ok ? '#b4ff04' : '#fbbf24'
                }}
              >
                {item.ok ? '● ' : '○ '}
                {item.label}
              </span>
            ))}

            <button
              type="button"
              onClick={() => setShowSetupGuide((v) => !v)}
              style={{
                background: '#182030',
                border: '1px solid #263042',
                borderRadius: '6px',
                padding: '5px 10px',
                color: '#cbd5e1',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              金鑰設定說明
              {showSetupGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
        </div>

        {showSetupGuide && (
          <div style={{ background: '#0a0d14', border: '1px solid #263042', borderRadius: '8px', padding: '14px', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.7 }}>
            <div style={{ fontWeight: 700, color: '#b4ff04', marginBottom: '6px' }}>Vercel 環境變數清單（設定完重新部屬即生效）</div>
            <ul style={{ margin: '0 0 10px 18px', padding: 0 }}>
              <li><code>GEMINI_API_KEY</code>：Google AI Studio 免費金鑰（AI 生成文案用）</li>
              <li><code>IG_USER_ID</code> ＋ <code>IG_ACCESS_TOKEN</code>：Meta Graph API 商業帳號 ID 與長效 Token</li>
              <li><code>THREADS_USER_ID</code> ＋ <code>THREADS_ACCESS_TOKEN</code>：Meta Threads API 使用者 ID 與長效 Token</li>
            </ul>
            <div style={{ fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>定時排程資料表（於 Supabase SQL Editor 執行一次即可）：</div>
            <pre style={{ margin: 0, padding: '10px', background: '#111622', borderRadius: '6px', overflowX: 'auto', fontSize: '11.5px', color: '#e2e8f0' }}>
{`create table if not exists public.social_posts (
  id uuid default gen_random_uuid() primary key,
  title text,
  platforms jsonb default '["instagram","threads"]'::jsonb,
  image_url text,
  ig_caption text,
  threads_text text,
  status text default 'scheduled',
  scheduled_at timestamptz,
  published_at timestamptz,
  publish_result jsonb,
  error_message text,
  created_at timestamptz default now()
);
alter table public.social_posts enable row level security;
create policy "Allow all social_posts" on public.social_posts for all to public using (true) with check (true);`}
            </pre>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background:
              feedback.type === 'success'
                ? 'rgba(34, 197, 94, 0.12)'
                : feedback.type === 'error'
                  ? 'rgba(239, 68, 68, 0.12)'
                  : 'rgba(59, 130, 246, 0.12)',
            border:
              feedback.type === 'success'
                ? '1px solid rgba(34, 197, 94, 0.35)'
                : feedback.type === 'error'
                  ? '1px solid rgba(239, 68, 68, 0.35)'
                  : '1px solid rgba(59, 130, 246, 0.35)',
            color:
              feedback.type === 'success'
                ? '#86efac'
                : feedback.type === 'error'
                  ? '#fca5a5'
                  : '#93c5fd'
          }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '18px', alignItems: 'start' }}>
        {/* Left: AI Copywriter & Media Selector */}
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc' }}>1. 選擇素材與 AI 造文</div>

          {/* 2-Mode Switcher: 場館介紹模式 vs AI 圖片生成模式 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', background: '#0a0d14', padding: '4px', borderRadius: '10px', border: '1px solid #1f2937' }}>
            <button
              type="button"
              onClick={() => {
                setLeftTab('gym');
                setMode('gym_spotlight');
                setUseIgPosterFrame(true);
                if (selectedGym?.coverImage) setImageUrl(selectedGym.coverImage);
              }}
              style={{
                padding: '9px 10px',
                borderRadius: '7px',
                border: 'none',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                background: leftTab === 'gym' ? '#1e293b' : 'transparent',
                color: leftTab === 'gym' ? '#b4ff04' : '#94a3b8'
              }}
            >
              🏋️ 場館介紹模式
            </button>
            <button
              type="button"
              onClick={() => {
                setLeftTab('ai_image');
                setMode('custom');
                setUseIgPosterFrame(false);
                if (imageUrl && gymPhotosPool.includes(imageUrl)) {
                  setImageUrl('');
                }
              }}
              style={{
                padding: '9px 10px',
                borderRadius: '7px',
                border: 'none',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                background: leftTab === 'ai_image' ? '#1e293b' : 'transparent',
                color: leftTab === 'ai_image' ? '#b4ff04' : '#94a3b8'
              }}
            >
              🎨 AI 圖片生成模式
            </button>
          </div>

          {leftTab === 'gym' ? (
            <div>
              <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>
                選擇合作場館（共 {approvedGyms.length} 間已上架）
              </label>
              <select
                value={selectedGym?.id || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedGymId(val);
                  setMode(val ? 'gym_spotlight' : 'custom');
                }}
                style={inputStyle}
              >
                {approvedGyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.city}{g.district} — {g.name}（NT${g.hourlyRate || 200}/時）
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', fontWeight: 600 }}>
                圖片提示詞（Gemini 將依 4:5 直式比例生成）
              </label>
              <textarea
                rows={3}
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                placeholder="例如：一位台灣自由健身教練在深色系現代化健身房指導學生做槓鈴深蹲，電影感打光，寫實攝影風格"
                style={{ ...inputStyle, resize: 'vertical' }}
              />
              <button
                type="button"
                disabled={isGeneratingImage}
                onClick={handleGenerateAiImage}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #b4ff04',
                  background: 'rgba(180, 255, 4, 0.12)',
                  color: '#b4ff04',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: isGeneratingImage ? 'not-allowed' : 'pointer',
                  opacity: isGeneratingImage ? 0.65 : 1
                }}
              >
                {isGeneratingImage ? '🎨 Gemini 繪圖生成中...' : '🎨 生成 4:5 AI 圖片'}
              </button>
            </div>
          )}

          {/* Image Picker */}
          <div style={{ borderTop: '1px solid #1f2937', paddingTop: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ImageIcon size={14} color="#b4ff04" />
                IG 4:5 貼文預覽（1080×1350）
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <label style={{ fontSize: '11.5px', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={useIgPosterFrame}
                    onChange={(e) => setUseIgPosterFrame(e.target.checked)}
                  />
                  套用 4:5 海報框
                </label>
                <label
                  style={{
                    fontSize: '12px',
                    color: '#b4ff04',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontWeight: 700
                  }}
                >
                  <Upload size={13} />
                  {isUploadingImg ? '上傳中...' : '上傳新圖'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadCustomImage} style={{ display: 'none' }} />
                </label>
              </div>
            </div>

            {imageUrl && (
              <div
                draggable
                onDragStart={(e) => {
                  const payload = { type: 'image', value: imageUrl };
                  dragPayloadRef.current = payload;
                  e.dataTransfer.effectAllowed = 'copy';
                  e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                  e.dataTransfer.setData('application/json', JSON.stringify(payload));
                }}
                title="可拖曳此圖片到下方表格欄位"
                style={{
                  margin: '0 auto 12px auto',
                  width: '100%',
                  maxWidth: '300px',
                  aspectRatio: '4 / 5',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  border: '1px solid #263042',
                  background: '#090d14',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  cursor: 'grab'
                }}
              >
                {useIgPosterFrame ? (
                  <>
                    <div style={{ position: 'relative', height: '64%', width: '100%', overflow: 'hidden' }}>
                      <img src={imageUrl} alt="貼文配圖預覽" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' }} />
                      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(9,13,20,0) 55%, rgba(9,13,20,1) 100%)' }} />
                    </div>
                    <div style={{ flex: 1, padding: '6px 14px 12px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', marginBottom: '6px' }}>
                          <div style={{ fontSize: '16px', fontWeight: 900, color: '#f8fafc', lineHeight: 1.25 }}>
                            {mode === 'gym_spotlight' && selectedGym ? selectedGym.name : '肌動組 GYMspot'}
                          </div>
                          <span style={{ color: '#b4ff04', fontSize: '12.5px', fontWeight: 900, whiteSpace: 'nowrap', flexShrink: 0 }}>
                            {mode === 'gym_spotlight' && selectedGym ? `NT$ ${selectedGym.hourlyRate || 200} / 小時` : 'NT$ 150 起 / 小時'}
                          </span>
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#cbd5e1', lineHeight: 1.35 }}>
                          {mode === 'gym_spotlight' && selectedGym
                            ? `${selectedGym.city || ''}${selectedGym.district || ''} · ${selectedGym.address || ''}`
                            : (customTopic || '全台自由教練場租即時預約地圖')}
                        </div>
                      </div>
                      <div style={{ borderTop: '1px solid #1e293b', paddingTop: '8px', fontSize: '10px', color: '#94a3b8' }}>
                        gymspot.space · 自由教練 · 線上即時預約
                      </div>
                    </div>
                  </>
                ) : (
                  <img src={imageUrl} alt="貼文配圖預覽" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                )}
              </div>
            )}

            {leftTab === 'gym' && orderedPhotos.length > 0 && (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                {orderedPhotos.map((src, i) => (
                  <div
                    key={src + i}
                    draggable
                    onDragStart={() => {
                      dragThumbIdxRef.current = i;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      const from = dragThumbIdxRef.current;
                      dragThumbIdxRef.current = null;
                      if (from === null || from === i) return;
                      setOrderedPhotos((prev) => {
                        const next = [...prev];
                        const [moved] = next.splice(from, 1);
                        next.splice(i, 0, moved);
                        return next;
                      });
                    }}
                    style={{
                      position: 'relative',
                      width: '54px',
                      height: '42px',
                      borderRadius: '6px',
                      overflow: 'hidden',
                      cursor: 'grab',
                      border: imageUrl === src ? '2px solid #b4ff04' : '1px solid #263042'
                    }}
                    onClick={() => {
                      setImageUrl(src);
                      setUseIgPosterFrame(!customUploadedPhotos.includes(src));
                    }}
                    title="點擊切換預覽，或拖曳調整順序"
                  >
                    <img src={src} alt={`圖 ${i + 1}`} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOrderedPhotos((prev) => {
                          const next = prev.filter((_, idx) => idx !== i);
                          if (imageUrl === src) setImageUrl(next[0] || '');
                          return next;
                        });
                        setCustomUploadedPhotos((prev) => prev.filter((p) => p !== src));
                      }}
                      style={{
                        position: 'absolute',
                        top: '1px',
                        right: '1px',
                        background: 'rgba(0,0,0,0.78)',
                        border: 'none',
                        color: '#f87171',
                        fontSize: '10px',
                        lineHeight: 1,
                        borderRadius: '4px',
                        cursor: 'pointer',
                        padding: '2px 4px'
                      }}
                      title="移除這張圖"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <input
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="貼上公開圖片網址 https://..."
              style={{ ...inputStyle, fontSize: '12px' }}
            />
          </div>
        </div>

        {/* Right: AI Copywriter, Dual-Platform Editors & Publish */}
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc' }}>2. 文案生成、編輯與發佈（IG ＋ Threads）</div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>
              內容提示詞（自己輸入想強調的重點、優惠或語氣指令）
            </label>
            <textarea
              rows={3}
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="例如：強調這間離板橋捷運站走路 3 分鐘、器材很新、免收學員人頭清潔費..."
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>語氣風格</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[
                { id: 'energetic', label: '熱血有張力' },
                { id: 'casual', label: '親切像朋友' },
                { id: 'professional', label: '專業簡潔' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTone(t.id)}
                  style={{
                    flex: 1,
                    padding: '7px 8px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: tone === t.id ? '#1e293b' : '#0a0d14',
                    border: `1px solid ${tone === t.id ? '#94a3b8' : '#263042'}`,
                    color: tone === t.id ? '#ffffff' : '#94a3b8'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerate}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '8px',
              border: 'none',
              background: '#b4ff04',
              color: '#000000',
              fontSize: '14px',
              fontWeight: 900,
              cursor: isGenerating ? 'not-allowed' : 'pointer',
              opacity: isGenerating ? 0.65 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}
          >
            <Sparkles size={16} />
            {isGenerating ? 'AI 撰寫 IG ＋ Threads 文案中...' : 'AI 一鍵生成 IG ＋ Threads 文案'}
          </button>

          {/* IG Caption */}
          <div
            draggable={Boolean(igCaption)}
            onDragStart={(e) => {
              e.dataTransfer.setData('application/json', JSON.stringify({ type: 'igCaption', value: igCaption }));
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#f472b6', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'grab' }}>
                <input type="checkbox" checked={postToIg} onChange={(e) => setPostToIg(e.target.checked)} />
                Instagram 貼文文案（{igCaption.length} 字 · 可拖曳進表格）
              </label>
              <button
                type="button"
                onClick={() => copyText('ig', igCaption)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                {copiedField === 'ig' ? <Check size={13} color="#b4ff04" /> : <Copy size={13} />}
                {copiedField === 'ig' ? '已複製' : '複製'}
              </button>
            </div>
            <textarea
              rows={8}
              value={igCaption}
              onChange={(e) => setIgCaption(e.target.value)}
              placeholder="點左側「AI 一鍵生成」或直接輸入 Instagram 貼文內容..."
              style={{ ...inputStyle, lineHeight: 1.6, resize: 'vertical' }}
            />
          </div>

          {/* Threads Text */}
          <div
            draggable={Boolean(threadsText)}
            onDragStart={(e) => {
              e.dataTransfer.setData('application/json', JSON.stringify({ type: 'threadsText', value: threadsText }));
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'grab' }}>
                <input type="checkbox" checked={postToThreads} onChange={(e) => setPostToThreads(e.target.checked)} />
                Threads（脆）貼文（
                <span style={{ color: threadsText.length > 500 ? '#f87171' : '#94a3b8' }}>
                  {threadsText.length} / 500
                </span>
                · 可拖曳進表格）
              </label>
              <button
                type="button"
                onClick={() => copyText('threads', threadsText)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                {copiedField === 'threads' ? <Check size={13} color="#b4ff04" /> : <Copy size={13} />}
                {copiedField === 'threads' ? '已複製' : '複製'}
              </button>
            </div>
            <textarea
              rows={5}
              value={threadsText}
              onChange={(e) => setThreadsText(e.target.value)}
              placeholder="點左側「AI 一鍵生成」或直接輸入 Threads 短文..."
              style={{ ...inputStyle, lineHeight: 1.6, resize: 'vertical' }}
            />
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid #1f2937', paddingTop: '14px' }}>
            <button
              type="button"
              disabled={isPublishing || (!igCaption && !threadsText)}
              onClick={handlePublishNow}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '8px',
                border: 'none',
                background: '#22c55e',
                color: '#052e16',
                fontSize: '14px',
                fontWeight: 900,
                cursor: isPublishing || (!igCaption && !threadsText) ? 'not-allowed' : 'pointer',
                opacity: isPublishing || (!igCaption && !threadsText) ? 0.55 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <Send size={15} />
              {isPublishing ? '發佈中（Meta 處理圖片需約 5 秒）...' : '立即發佈到已勾選平台'}
            </button>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: '160px', colorScheme: 'dark' }}
              />
              <button
                type="button"
                onClick={handleSchedulePost}
                style={{
                  padding: '10px 16px',
                  borderRadius: '8px',
                  border: '1px solid #334155',
                  background: '#182030',
                  color: '#f8fafc',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap'
                }}
              >
                <Calendar size={14} color="#b4ff04" />
                加入排程（固定 19:00 自動發佈）
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Editable Drag-and-Drop Content Queue Table */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Clock size={15} color="#b4ff04" />
            排程佇列與發佈表格（{posts.length} 列 · 可直接拖曳上方圖片/文案進儲存格，或點擊文字即時編輯）
          </div>
          <button
            type="button"
            onClick={handleAddEmptyRow}
            style={{
              padding: '7px 12px',
              borderRadius: '6px',
              border: '1px solid #b4ff04',
              background: 'rgba(180, 255, 4, 0.12)',
              color: '#b4ff04',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            + 新增空白列
          </button>
        </div>

        {loadingPosts ? (
          <div style={{ fontSize: '13px', color: '#64748b', padding: '12px 0' }}>載入紀錄中...</div>
        ) : posts.length === 0 ? (
          <div style={{ fontSize: '13px', color: '#64748b', padding: '12px 0' }}>
            目前還沒有排程列，點右上角「+ 新增空白列」或上方「加入排程」，即可開始拖曳編排貼文！
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '920px', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #263042', color: '#94a3b8', textAlign: 'left' }}>
                  <th style={{ padding: '10px 8px', width: '110px' }}>IG 圖片</th>
                  <th style={{ padding: '10px 8px', width: '28%' }}>IG 文案（可編輯）</th>
                  <th style={{ padding: '10px 8px', width: '110px' }}>Threads 圖片</th>
                  <th style={{ padding: '10px 8px', width: '26%' }}>Threads 文案（可編輯）</th>
                  <th style={{ padding: '10px 8px', width: '150px' }}>排程與狀態</th>
                  <th style={{ padding: '10px 8px', width: '90px', textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #182030', verticalAlign: 'top' }}>
                    {/* 1. IG Image */}
                    <td
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDropOnCell(p.id, 'image_url', e)}
                      style={{ padding: '10px 8px' }}
                    >
                      <div style={{ width: '84px', height: '105px', borderRadius: '6px', border: '1px dashed #334155', background: '#0a0d14', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                        {p.image_url ? (
                          <>
                            <img src={p.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <button
                              type="button"
                              onClick={() => handleUpdatePostField(p.id, 'image_url', '')}
                              style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.75)', border: 'none', color: '#f87171', fontSize: '10px', borderRadius: '4px', cursor: 'pointer', padding: '1px 4px' }}
                            >
                              ✕
                            </button>
                          </>
                        ) : (
                          <span style={{ fontSize: '10.5px', color: '#64748b', textAlign: 'center', padding: '4px' }}>拖曳圖片到此</span>
                        )}
                      </div>
                    </td>

                    {/* 2. IG Caption */}
                    <td
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDropOnCell(p.id, 'ig_caption', e)}
                      style={{ padding: '10px 8px' }}
                    >
                      <textarea
                        rows={4}
                        value={p.ig_caption || ''}
                        onChange={(e) => handleUpdatePostField(p.id, 'ig_caption', e.target.value)}
                        placeholder="拖曳或輸入 IG 文案..."
                        style={{ ...inputStyle, fontSize: '12px', padding: '8px', resize: 'vertical' }}
                      />
                    </td>

                    {/* 3. Threads Image */}
                    <td
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDropOnCell(p.id, 'threads_image_url', e)}
                      style={{ padding: '10px 8px' }}
                    >
                      <div style={{ width: '84px', height: '105px', borderRadius: '6px', border: '1px dashed #334155', background: '#0a0d14', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                        {p.threads_image_url ? (
                          <>
                            <img src={p.threads_image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <button
                              type="button"
                              onClick={() => handleUpdatePostField(p.id, 'threads_image_url', '')}
                              style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.75)', border: 'none', color: '#f87171', fontSize: '10px', borderRadius: '4px', cursor: 'pointer', padding: '1px 4px' }}
                            >
                              ✕
                            </button>
                          </>
                        ) : (
                          <span style={{ fontSize: '10.5px', color: '#64748b', textAlign: 'center', padding: '4px' }}>拖曳圖片（可留空）</span>
                        )}
                      </div>
                    </td>

                    {/* 4. Threads Text */}
                    <td
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDropOnCell(p.id, 'threads_text', e)}
                      style={{ padding: '10px 8px' }}
                    >
                      <textarea
                        rows={4}
                        value={p.threads_text || ''}
                        onChange={(e) => handleUpdatePostField(p.id, 'threads_text', e.target.value)}
                        placeholder="拖曳或輸入 Threads 文案..."
                        style={{ ...inputStyle, fontSize: '12px', padding: '8px', resize: 'vertical' }}
                      />
                    </td>

                    {/* 5. Status & Schedule */}
                    <td style={{ padding: '10px 8px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          marginBottom: '6px',
                          background:
                            p.status === 'published'
                              ? 'rgba(34,197,94,0.15)'
                              : p.status === 'failed'
                                ? 'rgba(239,68,68,0.15)'
                                : 'rgba(250,204,21,0.15)',
                          color:
                            p.status === 'published'
                              ? '#86efac'
                              : p.status === 'failed'
                                ? '#fca5a5'
                                : '#fde047'
                        }}
                      >
                        {p.status === 'published' ? '已發佈' : p.status === 'failed' ? '發佈失敗' : '排程中'}
                      </span>
                      <input
                        type="date"
                        value={(() => {
                          if (!p.scheduled_at) return '';
                          const d = new Date(p.scheduled_at);
                          if (Number.isNaN(d.getTime())) return '';
                          const pad = (n) => String(n).padStart(2, '0');
                          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                        })()}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          handleUpdatePostField(p.id, 'scheduled_at', new Date(`${e.target.value}T19:00:00`).toISOString());
                        }}
                        style={{ ...inputStyle, fontSize: '11px', padding: '5px 6px', colorScheme: 'dark', marginTop: '4px' }}
                      />
                      <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>19:00 自動發佈</div>
                      {p.error_message && (
                        <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '4px' }}>{p.error_message}</div>
                      )}
                    </td>

                    {/* 6. Actions */}
                    <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
                        <button
                          type="button"
                          disabled={isPublishing}
                          onClick={() => handlePublishRow(p)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: 'none',
                            background: '#22c55e',
                            color: '#052e16',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            cursor: 'pointer'
                          }}
                        >
                          立即發佈
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePost(p.id)}
                          style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
                          title="刪除此列"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* 4:5 IG Crop Modal */}
      {cropState && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0,0,0,0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div style={{ background: '#111622', border: '1px solid #263042', borderRadius: '12px', padding: '18px', width: '100%', maxWidth: '380px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#f8fafc' }}>
              裁切 IG 4:5 比例（拖曳調整位置）
            </div>
            <div
              onMouseDown={(e) => {
                cropDragRef.current = { startX: e.clientX, startY: e.clientY, origX: cropState.offsetX, origY: cropState.offsetY };
              }}
              onMouseMove={(e) => {
                if (!cropDragRef.current) return;
                const dx = e.clientX - cropDragRef.current.startX;
                const dy = e.clientY - cropDragRef.current.startY;
                setCropState((prev) => prev ? { ...prev, offsetX: cropDragRef.current.origX + dx, offsetY: cropDragRef.current.origY + dy } : null);
              }}
              onMouseUp={() => { cropDragRef.current = null; }}
              onMouseLeave={() => { cropDragRef.current = null; }}
              style={{
                width: '320px',
                height: '400px',
                margin: '0 auto',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '2px solid #b4ff04',
                background: '#000000',
                position: 'relative',
                cursor: 'move',
                userSelect: 'none'
              }}
            >
              <img
                src={cropState.dataUrl}
                alt="裁切預覽"
                draggable={false}
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  maxWidth: '100%',
                  maxHeight: '100%',
                  width: 'auto',
                  height: 'auto',
                  transform: `translate(calc(-50% + ${cropState.offsetX}px), calc(-50% + ${cropState.offsetY}px)) scale(${cropState.zoom})`,
                  pointerEvents: 'none'
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '12px', color: '#94a3b8', whiteSpace: 'nowrap' }}>縮放 {cropState.zoom.toFixed(1)}x</span>
              <input
                type="range"
                min="0.4"
                max="3"
                step="0.05"
                value={cropState.zoom}
                onChange={(e) => setCropState((prev) => prev ? { ...prev, zoom: Number(e.target.value) } : null)}
                style={{ flex: 1, accentColor: '#b4ff04' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setCropState(null)}
                style={{ flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid #334155', background: '#182030', color: '#cbd5e1', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={isUploadingImg}
                onClick={handleConfirmCropUpload}
                style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none', background: '#b4ff04', color: '#000000', fontSize: '13px', fontWeight: 900, cursor: isUploadingImg ? 'not-allowed' : 'pointer' }}
              >
                {isUploadingImg ? '上傳中...' : '確認裁切並上傳'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

