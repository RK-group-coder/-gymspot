import React, { useState } from 'react';
import { 
  ArrowLeft, 
  MapPin, 
  Building2, 
  AlertCircle, 
  CheckCircle2, 
  Dumbbell, 
  Clock, 
  DollarSign, 
  ShieldCheck, 
  Sparkles,
  Mail,
  MessageSquare
} from 'lucide-react';
import { LegalFooter } from './LegalPages';

export default function AboutPage({ gymCount = 15, onNavigateHome, onOpenRegister, onOpenTerms, onOpenAntiFraud }) {
  return (
    <div className="about-page-steel-bg" style={{
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      {/* 1. Top Welcome Hero Section */}
      <div style={{
        maxWidth: '960px',
        margin: '0 auto',
        padding: '68px 24px 64px',
        textAlign: 'center',
        position: 'relative',
        zIndex: 1
      }}>
        {/* Ambient Glow */}
        <div style={{
          position: 'absolute',
          top: '15px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '560px',
          height: '240px',
          background: 'radial-gradient(ellipse at center, rgba(180, 255, 4, 0.14) 0%, rgba(7, 10, 16, 0) 70%)',
          filter: 'blur(55px)',
          zIndex: -1,
          pointerEvents: 'none'
        }} />

        <h1 style={{
          fontSize: 'clamp(34px, 5.2vw, 56px)',
          fontWeight: 900,
          lineHeight: 1.28,
          margin: '0 0 22px',
          color: '#ffffff',
          letterSpacing: '-0.5px'
        }}>
          歡迎使用{' '}
          <span style={{ color: '#ffffff', textShadow: '0 0 22px rgba(255, 255, 255, 0.85)' }}>GYM</span>
          <span style={{ color: '#b4ff04', textShadow: '0 0 25px rgba(180, 255, 4, 0.55)' }}>spot</span>{' '}
          場租地圖
        </h1>

        <p style={{
          fontSize: 'clamp(16px, 2vw, 20px)',
          color: '#e2e8f0',
          maxWidth: '720px',
          margin: '0 auto 14px',
          lineHeight: 1.75,
          fontWeight: 600
        }}>
          使用我們的預約點數，享有全台{' '}
          <strong style={{
            color: '#b4ff04',
            fontSize: '1.15em',
            fontWeight: 900,
            padding: '0 4px',
            textShadow: '0 0 16px rgba(180, 255, 4, 0.45)'
          }}>
            {gymCount}
          </strong>{' '}
          間合作場館的預約場租服務
        </p>

        <div style={{
          fontSize: 'clamp(15px, 1.8vw, 18px)',
          color: '#b4ff04',
          fontWeight: 800,
          letterSpacing: '0.12em',
          marginTop: '6px'
        }}>
          簡單預約・無繁瑣流程
        </div>

        {/* 去背版「GYMspot 簡單預約三步驟」圖解 */}
        <div style={{
          marginTop: '36px',
          display: 'flex',
          justifyContent: 'center'
        }}>
          <img
            src="/about-steps-transparent.png"
            alt="GYMspot 簡單預約三步驟：Step 01 打開地圖尋找適合場館、Step 02 選擇預約時段發送預約請求、Step 03 獲得商家確認成功預約場租"
            style={{
              width: '100%',
              maxWidth: '780px',
              height: 'auto',
              display: 'block'
            }}
          />
        </div>
      </div>

      {/* Divider & Moved Down Section: 為什麼我們創立「肌動組 GYMspot」 */}
      <div style={{
        borderTop: '1px solid rgba(255, 255, 255, 0.16)',
        maxWidth: '900px',
        margin: '0 auto',
        padding: '54px 24px 32px',
        textAlign: 'center',
        position: 'relative',
        zIndex: 1
      }}>
        <h2 style={{
          fontSize: 'clamp(28px, 4.2vw, 44px)',
          fontWeight: 900,
          lineHeight: 1.3,
          margin: '0 0 14px',
          color: '#ffffff',
          letterSpacing: '-0.5px'
        }}>
          為什麼我們創立<br />
          <span>
            「<span style={{ color: '#ffffff', textShadow: '0 0 22px rgba(255, 255, 255, 0.85)' }}>肌動組 GYM</span><span style={{ color: '#b4ff04', textShadow: '0 0 25px rgba(180, 255, 4, 0.55)' }}>spot</span>」
          </span>
        </h2>

        <p style={{
          fontSize: '16px',
          color: '#cbd5e1',
          maxWidth: '680px',
          margin: '0 auto',
          lineHeight: 1.8
        }}>
          由一群資深自由教練與熱愛重訓的工程師共同發起。
        </p>
      </div>

      {/* 2. Main Full-Bleed Story Sections (無框框、貼滿左右兩側) */}
      <main style={{ width: '100%', position: 'relative', zIndex: 1 }}>
        {/* Section A: 我們在台灣看見了什麼問題？ (上下白線分隔、左側照片貼滿最左壁，右側文字在照片高度上下置中) */}
        <section 
          className="story-section" 
          style={{ 
            background: 'transparent',
            borderTop: '1px solid rgba(255, 255, 255, 0.35)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.35)'
          }}
        >
          {/* 左側照片：連上最左側螢幕邊緣 */}
          <div className="story-img-side">
            <img 
              src="/about-gym-corner.jpg?v=2" 
              alt="健身房場館角落實景" 
            />
          </div>

          {/* 右側文字：在照片高度範圍內 100% 上下垂直居中 + 水平居中 */}
          <div 
            className="story-text-side" 
            style={{ 
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              height: '100%',
              width: '100%',
              textAlign: 'center',
              padding: '60px 48px',
              boxSizing: 'border-box'
            }}
          >
            <div className="story-text-inner" style={{ textAlign: 'center', margin: 'auto 0', maxWidth: '580px' }}>
              <h2 style={{ 
                fontSize: 'clamp(22px, 2.5vw, 28px)', 
                fontWeight: 900, 
                color: '#ffffff', 
                margin: '0 auto 20px', 
                lineHeight: 1.35,
                textAlign: 'center' 
              }}>
                我們看見的痛點：要在台灣找一個能帶人的場地，到底有多難？
              </h2>

              <div style={{
                fontSize: '15px',
                lineHeight: 2.15,
                color: '#cbd5e1',
                letterSpacing: '0.2px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                textAlign: 'center'
              }}>
                <p style={{ margin: 0, textAlign: 'center' }}>
                  我們團隊的幾位夥伴，過去其實也全都是在第一線接案的自由健身教練。在真正出來自己帶課後才深刻發現，要在台灣找到一間「能合法友善帶人」的場租健身房，真的非常非常困難。
                </p>
                <p style={{ margin: 0, textAlign: 'center' }}>
                  就算有些店家確實有提供場租服務，資訊也極端不透明——每家店家點開 Google Maps 一家家找，根本看不出哪間能租、哪間不能租；有些店家明明有在做場租，網路上卻連一丁點費用與規則都沒有放出來。往往在手機前面花了好幾個小時、好不容易篩選出幾家後，教練還得親自頂著大太陽一家家實地走訪現場，櫃檯詢問後才能問到真實報價、確認深蹲架台數與器材規格，整個過程既繁瑣又心力交瘁。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section B: 於是，我們決定徹底終結這場折磨 (上下白線分隔、左側文字在照片高度上下置中，右側照片貼滿最右壁) */}
        <section 
          className="story-section reverse" 
          style={{ 
            background: 'transparent',
            borderTop: '1px solid rgba(255, 255, 255, 0.35)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.35)'
          }}
        >
          {/* 右側照片：連上最右側螢幕邊緣 */}
          <div className="story-img-side">
            <img 
              src="/about-coach-squat.jpg?v=3" 
              alt="健身房自由重量與深蹲架實景" 
            />
          </div>

          {/* 左側文字：在照片高度範圍內 100% 上下垂直居中 + 水平居中 */}
          <div 
            className="story-text-side" 
            style={{ 
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              height: '100%',
              width: '100%',
              textAlign: 'center',
              padding: '60px 48px',
              boxSizing: 'border-box'
            }}
          >
            <div className="story-text-inner" style={{ textAlign: 'center', margin: 'auto 0', maxWidth: '580px' }}>
              <h2 style={{ 
                fontSize: 'clamp(22px, 2.5vw, 28px)', 
                fontWeight: 900, 
                color: '#ffffff', 
                margin: '0 auto 20px', 
                lineHeight: 1.35,
                textAlign: 'center' 
              }}>
                於是，我們決定徹底終結這場找場地的折磨
              </h2>

              <div style={{
                fontSize: '15px',
                lineHeight: 2.15,
                color: '#e2e8f0',
                letterSpacing: '0.2px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                textAlign: 'center'
              }}>
                <p style={{ margin: 0, textAlign: 'center' }}>
                  正因為我們自己親身走過這段到處碰壁的痛苦過程，才下定決心打造「肌動組 GYMspot」。我們做的事情很單純，就是幫自由教練把全台灣真正有提供場租的健身房與工作室全部找出來整理在地圖上，讓大家能一目了然直接比較各家每小時場租價格與距離，在最短時間內挑選出對教練和學員最方便、最合適的健身房去教課。
                </p>
                <p style={{ margin: 0, textAlign: 'center' }}>
                  更重要的是，我們提供了透明即時的線上預約機制。教練出門前就能先預約好時段，再也不用私訊店家苦苦等待回覆，更不用擔心帶著學員大老遠到了現場，才突然發現客滿、根本沒有位置可以教課。把找場地與確認檔期的折磨交給系統，讓教練能安心專注在帶好每一堂課。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 全台各縣市場租健身房導覽（SEO 內部連結網） */}
        <section style={{ maxWidth: '1080px', margin: '0 auto 36px', padding: '0 24px', textAlign: 'center' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#f8fafc', marginBottom: '14px' }}>
            全台各縣市自由教練場租健身房導覽
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px' }}>
            {[
              ['taipei', '台北場租健身房'], ['new-taipei', '新北場租健身房'], ['taoyuan', '桃園場租健身房'],
              ['hsinchu-city', '新竹市場租健身房'], ['hsinchu-county', '新竹縣場租健身房'], ['keelung', '基隆場租健身房'],
              ['yilan', '宜蘭場租健身房'], ['miaoli', '苗栗場租健身房'], ['taichung', '台中場租健身房'],
              ['changhua', '彰化場租健身房'], ['nantou', '南投場租健身房'], ['yunlin', '雲林場租健身房'],
              ['chiayi-city', '嘉義市場租健身房'], ['chiayi-county', '嘉義縣場租健身房'], ['tainan', '台南場租健身房'],
              ['kaohsiung', '高雄場租健身房'], ['pingtung', '屏東場租健身房'], ['hualien', '花蓮場租健身房'],
              ['taitung', '台東場租健身房'], ['penghu', '澎湖場租健身房'], ['kinmen', '金門場租健身房'],
              ['lienchiang', '馬祖場租健身房']
            ].map(([slug, label]) => (
              <a
                key={slug}
                href={`/area/${slug}`}
                style={{
                  fontSize: '12.5px',
                  color: '#cbd5e1',
                  background: '#0b0f17',
                  border: '1px solid #1f2937',
                  borderRadius: '999px',
                  padding: '6px 13px',
                  textDecoration: 'none',
                  fontWeight: 600
                }}
              >
                {label}
              </a>
            ))}
          </div>
        </section>

        <div style={{ height: '24px' }} />
      </main>

      {/* 3. Footer (Multi-Column Horizontal Layout with Stacked Policies) */}
      <LegalFooter
        onNavigateHome={onNavigateHome}
        onNavigate={(path) => onOpenTerms(path)}
      />
    </div>
  );
}
