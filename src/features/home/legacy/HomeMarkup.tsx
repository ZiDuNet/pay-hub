// @ts-nocheck
/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/* eslint-disable */
import { Link } from '@tanstack/react-router'

// 由 old/home.html 的 body 结构转换而来：保留原有 class 与 id，
// 以便原站点的样式与动画脚本可以 1:1 生效。
export function HomeMarkup() {
  return (
    <>

  
  <header className="site-header">
    <div className="container-shell">
      <a href="#top" aria-label="LeeFun AI 首页" className="liquid-glass header-brand">
        <img src="/legacy/site/assets/brand-logo.png" alt="LeeFun AI" width="24" height="24"/>
        <span className="font-heading header-brand-text">LeeFun AI</span>
      </a>

      <nav aria-label="Main" className="liquid-glass header-nav">
        <a href="#top" className="nav-link is-active" data-i18n="nav.home">首页</a>
        <a href="#capabilities" className="nav-link" data-i18n="nav.capabilities">Token 服务能力</a>
        <a href="#pricing" className="nav-link" data-i18n="nav.pricing">计费方案</a>
        <a href="#quickstart" className="nav-link" data-i18n="nav.docs">接入文档</a>
        <a href="https://aiapi.leefun.top/docs" target="_blank" rel="noopener" className="nav-link" data-i18n="nav.apidocs">API 文档</a>
        <button type="button" className="nav-link" data-invoice-open data-i18n="nav.invoice">企业开票</button>
      </nav>

      <div className="liquid-glass header-controls">
        <button type="button" className="header-cta" data-login-open data-i18n="nav.login">登录</button>

        <button id="theme-toggle" type="button" className="icon-btn" aria-label="Switch theme">
          <svg id="theme-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="20" height="14" x="2" y="3" rx="2"/>
            <line x1="8" x2="16" y1="21" y2="21"/>
            <line x1="12" x2="12" y1="17" y2="21"/>
          </svg>
        </button>

        <button id="lang-toggle" type="button" className="lang-btn" aria-expanded="false" aria-haspopup="listbox">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 8 6 6"/>
            <path d="m4 14 6-6 2-3"/>
            <path d="M2 5h12"/>
            <path d="M7 2h1"/>
            <path d="m22 22-5-10-5 10"/>
            <path d="M14 18h6"/>
          </svg>
          <span id="lang-current">简体中文</span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6"/>
          </svg>
        </button>

        <div id="lang-dropdown" className="lang-dropdown" role="listbox" aria-label="选择语言">
          <button type="button" className="lang-option" data-lang="en">
            <span>English</span>
            <span className="lang-check" aria-hidden="true"></span>
          </button>
          <button type="button" className="lang-option is-selected" data-lang="zh">
            <span>简体中文</span>
            <span className="lang-check" aria-hidden="true">✓</span>
          </button>
        </div>

        <button id="mobile-menu-btn" type="button" className="icon-btn mobile-menu-btn" aria-label="打开菜单" aria-expanded="false">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="4" x2="20" y1="6" y2="6"/>
            <line x1="4" x2="20" y1="12" y2="12"/>
            <line x1="4" x2="20" y1="18" y2="18"/>
          </svg>
        </button>
      </div>
    </div>
  </header>

  <div id="mobile-drawer" className="liquid-glass mobile-drawer">
    <a href="#top" className="nav-link is-active" data-i18n="nav.home">首页</a>
    <a href="#capabilities" className="nav-link" data-i18n="nav.capabilities">Token 服务能力</a>
    <a href="#pricing" className="nav-link" data-i18n="nav.pricing">计费方案</a>
    <a href="#quickstart" className="nav-link" data-i18n="nav.docs">接入文档</a>
    <a href="https://aiapi.leefun.top/docs" target="_blank" rel="noopener" className="nav-link" data-i18n="nav.apidocs">API 文档</a>
    <button type="button" className="nav-link" data-invoice-open data-i18n="nav.invoice">企业开票</button>
    <button type="button" className="nav-link nav-link-cta" data-login-open data-i18n="nav.login">登录</button>
  </div>

  <main id="top">
    
    <section id="hero-section" className="hero-section">
      <div className="hero-backdrop-glow" aria-hidden="true"></div>
      <div id="gargantua-stage" className="hero-canvas-stage" aria-hidden="true">
        <canvas id="gargantua-canvas"></canvas>
      </div>
      <div className="hero-scrim-mobile" aria-hidden="true"></div>
      <div className="hero-scrim-desktop" aria-hidden="true"></div>

      <div className="container-shell">
        <div className="hero-content">
          <div className="hero-eyebrow">
            <span className="hero-eyebrow-dot" aria-hidden="true"></span>
            <span data-i18n="hero.eyebrow">企业级 AI Token 服务与算力网络</span>
          </div>

          <h1 className="font-heading hero-title">
            <span data-i18n="hero.title1">一线直连</span><br/>
            <span data-i18n="hero.title2">万模汇聚</span>
          </h1>

          <p className="hero-subtitle">
            <span data-i18n="hero.sub2">LeeFun AI 企业专线直连，覆盖 LLM / 多模态 / 图像 / 视频 / ASR / TTS，高并发不限速、按量透明计费。</span>
          </p>

          <div className="hero-cta-row">
            <Link to='/keys' className="btn-hero-primary" data-auth-cta data-auth-in="/keys">
              <span data-i18n="hero.ctaPrimary">立即获取 API Key</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14"/>
                <path d="m12 5 7 7-7 7"/>
              </svg>
            </Link>
            <Link to='/pricing' className="btn-hero-secondary" data-auth-cta data-auth-in="/pricing" data-i18n="hero.ctaSecondary">查看计费方案</Link>
          </div>

          <div className="hero-star-links">
            <a href="#capabilities" className="hero-star-link">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5"/>
              </svg>
              <span data-i18n="hero.trust1">100% OpenAI / Claude 协议兼容</span>
            </a>
            <a href="#pricing" className="hero-star-link">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5"/>
              </svg>
              <span data-i18n="hero.trust2">支付宝 / 微信 / 企业对公发票</span>
            </a>
          </div>

          <div className="hero-stats">
            <div className="hero-stat-item">
              <span className="font-heading hero-stat-value">99.95%</span>
              <span className="hero-stat-label" data-i18n="hero.statSla">SLA 专线可用性</span>
            </div>
            <div className="hero-stat-item">
              <span className="font-heading hero-stat-value">30+</span>
              <span className="hero-stat-label" data-i18n="hero.statProviders">主流模型厂商</span>
            </div>
            <div className="hero-stat-item">
              <span className="font-heading hero-stat-value">&lt; 180ms</span>
              <span className="hero-stat-label" data-i18n="hero.statLatency">首字响应延迟</span>
            </div>
          </div>
        </div>
      </div>

      <span className="hero-inspiration-caption" data-i18n="hero.caption">LeeFun AI · 高可用智能算力枢纽</span>
    </section>

    
    <section id="demo" className="page-section container-shell reveal-block">
      <div className="section-header">
        <div className="section-badge-wrap">
          <span className="section-badge-spin" aria-hidden="true"></span>
          <span className="section-badge-inner" data-i18n="demo.badge">控制台演示</span>
        </div>
        <h2 className="font-heading section-title" data-i18n="demo.title">看 LeeFun AI 如何运转</h2>
        <p className="section-subtitle" data-i18n="demo.subtitle">
          企业级通道池调度、实时健康熔断、按 Token 精准计费与日志审计——点击左下角按钮体验实时控制台视图。
        </p>
      </div>

      <div id="demo-frame" className="demo-frame">
        <div className="leefun-poster demo-poster">
          <div className="leefun-orbit-stage" aria-hidden="true">
            <div className="leefun-orbit-ring-outer"></div>
            <div className="leefun-orbit-ring"></div>
            <div className="leefun-hub-orb">
              <img src="/legacy/site/assets/brand-logo.png" alt="LeeFun AI" width="38" height="38"/>
            </div>
            <span className="leefun-orbit-chip" style={{top: "10%", left: "14%"}}>OpenAI · GPT-5.5</span>
            <span className="leefun-orbit-chip" style={{top: "6%", right: "14%"}}>Anthropic · Claude</span>
            <span className="leefun-orbit-chip" style={{bottom: "14%", left: "8%"}}>Google · Gemini</span>
            <span className="leefun-orbit-chip" style={{bottom: "8%", right: "12%"}}>DeepSeek · V4</span>
            <span className="leefun-orbit-chip" style={{top: "46%", left: "-2%"}}>Meta · Llama 4</span>
            <span className="leefun-orbit-chip" style={{top: "46%", right: "-2%"}}>Qwen · 3.5</span>
          </div>
          <div className="leefun-poster-eyebrow">LEEFUN AI TOKEN HUB</div>
          <h3 className="font-heading leefun-poster-title" data-i18n="demo.posterTitle">一个 Token 枢纽，直连全球顶尖模型</h3>
          <p className="leefun-poster-sub" data-i18n="demo.posterSub">多线路高速专线 · 自动故障切换 · 按量透明计费</p>
        </div>

        
        <div className="demo-console" aria-live="polite">
          <div className="demo-console-top">
            <div style={{display: "flex", alignItems: "center", gap: "0.6rem"}}>
              <img src="/legacy/site/assets/brand-logo.png" alt="" width="20" height="20"/>
              <span className="font-heading" style={{fontSize: "0.9rem"}}>LeeFun AI 商业控制台 · 实时状态</span>
            </div>
            <div className="demo-console-tabs">
              <button type="button" className="demo-tab is-active" data-demo-tab="routes">加权调度池</button>
              <button type="button" className="demo-tab" data-demo-tab="models">模型与倍率</button>
              <button type="button" className="demo-tab" data-demo-tab="billing">账单与额度</button>
            </div>
          </div>
          <div id="demo-console-body" className="demo-console-grid">
            <div className="demo-metric-card">
              <span style={{fontSize: "0.75rem", color: "#a1a1aa"}}>24 小时服务请求</span>
              <strong className="font-heading" style={{fontSize: "1.6rem", color: "#fff"}}>3,482,190</strong>
              <span style={{fontSize: "0.72rem", color: "#34d399"}}>成功率 99.97%</span>
            </div>
            <div className="demo-metric-card">
              <span style={{fontSize: "0.75rem", color: "#a1a1aa"}}>专线平均首字延迟</span>
              <strong className="font-heading" style={{fontSize: "1.6rem", color: "#fff"}}>172 ms</strong>
              <span style={{fontSize: "0.72rem", color: "#38bdf8"}}>智能健康检测 + 毫秒级切换</span>
            </div>
            <div className="demo-metric-card">
              <span style={{fontSize: "0.75rem", color: "#a1a1aa"}}>本月企业客户节省</span>
              <strong className="font-heading" style={{fontSize: "1.6rem", color: "#fff"}}>¥48,920</strong>
              <span style={{fontSize: "0.72rem", color: "#2dd4bf"}}>Prompt Cache 命中率 38.6%</span>
            </div>
            <div className="demo-console-table">
              <div style={{display: "flex", justifyContent: "space-between", color: "#a1a1aa", fontSize: "0.74rem", marginBottom: "0.2rem"}}>
                <span>多路并发服务节点</span>
                <span>统一端点 api.leefun.top/v1</span>
              </div>
              <div className="demo-row">
                <span className="font-mono">gpt-5.5</span>
                <span>US-East 企业专线池 (20 路)</span>
                <span className="font-mono">168ms</span>
                <span className="demo-pill-ok">● 在线</span>
              </div>
              <div className="demo-row">
                <span className="font-mono">claude-opus-4-8</span>
                <span>Vertex + Bedrock 混合通道</span>
                <span className="font-mono">215ms</span>
                <span className="demo-pill-ok">● 在线</span>
              </div>
              <div className="demo-row">
                <span className="font-mono">deepseek-v4-pro</span>
                <span>国内高速 BGP 专线节点</span>
                <span className="font-mono">124ms</span>
                <span className="demo-pill-ok">● 在线</span>
              </div>
            </div>
          </div>
        </div>

        <button id="demo-play-btn" type="button" className="demo-play-btn" aria-label="播放演示">
          <svg id="demo-play-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="6 4 20 12 6 20 6 4"/>
          </svg>
        </button>
      </div>
    </section>

    
    <section className="marquee-section reveal-block">
      <h2 className="marquee-heading" data-i18n="marquee.title">填上 Base URL 与 Key，即刻接入主流 AI 客户端与开发框架</h2>
      <div className="marquee-viewport">
        <div id="marquee-track" className="marquee-track"></div>
      </div>
    </section>

    
    <section className="page-section container-shell reveal-block">
      <div className="section-header">
        <div className="section-badge-wrap">
          <span className="section-badge-spin" aria-hidden="true"></span>
          <span className="section-badge-inner" data-i18n="partners.badge">服务保障</span>
        </div>
        <h2 className="font-heading section-title" data-i18n="partners.title">专为生产业务打造的 AI 基础设施</h2>
        <p className="section-subtitle" data-i18n="partners.subtitle">
          从个人开发者工具到高并发企业级 AI 应用，LeeFun AI 提供稳定、合规、省心的算力分发体验。
        </p>
      </div>

      <div className="partners-box">
        <div id="partners-grid" className="partners-grid"></div>
      </div>
    </section>

    
    <section id="capabilities" className="page-section container-shell reveal-block">
      <div className="section-header">
        <div className="section-badge-wrap">
          <span className="section-badge-spin" aria-hidden="true"></span>
          <span className="section-badge-inner" data-i18n="bento.badge">核心能力</span>
        </div>
        <h2 className="font-heading section-title" data-i18n="bento.title">企业级 AI Token 服务</h2>
        <p className="section-subtitle" data-i18n="bento.subtitle">
          无需折腾多平台账号与海外卡，LeeFun AI 为你的所有应用提供统一端点、高并发池与精细化额度管理。
        </p>
      </div>

      <div className="bento-grid">
        
        <article className="bento-card bento-col-1">
          <div className="bento-preview">
            <div className="api-mini-card">
              <div style={{fontSize: "0.9rem", fontWeight: "600", marginBottom: "0.25rem"}} data-i18n="bento.c1.innerTitle">一套端点覆盖全部模型</div>
              <div style={{fontSize: "0.75rem", color: "var(--muted-foreground)", lineHeight: "1.45", marginBottom: "0.75rem"}} data-i18n="bento.c1.innerDesc">
                100% 兼容 OpenAI / Claude 协议，替换一行配置即刻上线。
              </div>
              <label htmlFor="api-endpoint-demo" style={{display: "block", fontSize: "0.72rem", fontWeight: "500"}} data-i18n="bento.c1.label">服务接入地址 (Base URL)</label>
              <div className="api-input-row">
                <input id="api-endpoint-demo" type="text" readonly value="https://api.leefun.top/v1" className="api-mini-input"/>
                <button id="copy-endpoint-btn" type="button" className="api-copy-btn">复制</button>
              </div>
            </div>
          </div>
          <div className="bento-body">
            <svg className="bento-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>
            </svg>
            <h3 className="font-heading bento-title" data-i18n="bento.c1.title">统一 API 接入</h3>
            <p className="bento-desc" data-i18n="bento.c1.desc">一个 API Key 统一调度 30+ 厂商，无需维护多套 SDK。</p>
          </div>
        </article>

        
        <article className="bento-card bento-col-2">
          <div className="bento-preview">
            <div className="command-box">
              <input id="model-search-input" type="text" className="command-search" placeholder="搜索模型（如 claude、gpt、deepseek）…" aria-label="搜索模型"/>
              <div id="model-search-list" className="command-list">
                <div className="command-item">gpt-5.5</div>
                <div className="command-item">claude-opus-4-8</div>
                <div className="command-item">gemini-3.1-pro</div>
                <div className="command-item">deepseek-v4-pro</div>
                <div className="command-item">llama-4-maverick</div>
                <div className="command-item">mistral-large-3</div>
              </div>
            </div>
          </div>
          <div className="bento-body">
            <svg className="bento-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"/>
              <path d="m21 21-4.3-4.3"/>
            </svg>
            <h3 className="font-heading bento-title" data-i18n="bento.c2.title">百款前沿模型秒切</h3>
            <p className="bento-desc" data-i18n="bento.c2.desc">同步官方最新旗舰模型与国产高性价比模型，随选随用。</p>
          </div>
        </article>

        
        <article className="bento-card bento-col-2">
          <div className="bento-preview">
            <div className="network-diagram">
              <svg className="network-svg" viewBox="0 0 680 240" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="beam-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#14e0b8"/>
                    <stop offset="50%" stopColor="#0ea5e9"/>
                    <stop offset="100%" stopColor="#38bdf8"/>
                  </linearGradient>
                </defs>
                
                <path d="M 185 120 L 340 120" stroke="rgba(161,161,170,0.22)" strokeWidth="1.5" fill="none"/>
                <path d="M 185 120 L 340 120" stroke="url(#beam-grad)" strokeWidth="2" fill="none" className="beam-pulse"/>
                
                <path d="M 340 120 C 440 120, 460 28, 560 28" stroke="rgba(161,161,170,0.22)" strokeWidth="1.5" fill="none"/>
                <path d="M 340 120 C 440 120, 460 74, 560 74" stroke="rgba(161,161,170,0.22)" strokeWidth="1.5" fill="none"/>
                <path d="M 340 120 L 560 120" stroke="rgba(161,161,170,0.22)" strokeWidth="1.5" fill="none"/>
                <path d="M 340 120 C 440 120, 460 166, 560 166" stroke="rgba(161,161,170,0.22)" strokeWidth="1.5" fill="none"/>
                <path d="M 340 120 C 440 120, 460 212, 560 212" stroke="rgba(161,161,170,0.22)" strokeWidth="1.5" fill="none"/>

                <path d="M 340 120 C 440 120, 460 28, 560 28" stroke="url(#beam-grad)" strokeWidth="2" fill="none" className="beam-pulse delay-1"/>
                <path d="M 340 120 C 440 120, 460 74, 560 74" stroke="url(#beam-grad)" strokeWidth="2" fill="none" className="beam-pulse delay-2"/>
                <path d="M 340 120 L 560 120" stroke="url(#beam-grad)" strokeWidth="2" fill="none" className="beam-pulse delay-3"/>
                <path d="M 340 120 C 440 120, 460 166, 560 166" stroke="url(#beam-grad)" strokeWidth="2" fill="none" className="beam-pulse delay-4"/>
                <path d="M 340 120 C 440 120, 460 212, 560 212" stroke="url(#beam-grad)" strokeWidth="2" fill="none" className="beam-pulse delay-2"/>
              </svg>

              
              <div className="network-node" style={{left: "calc(27% - 1.35rem)", top: "calc(50% - 1.35rem)", width: "2.7rem", height: "2.7rem"}}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
              </div>

              
              <div className="network-node" style={{left: "calc(50% - 2rem)", top: "calc(50% - 2rem)", width: "4rem", height: "4rem", boxShadow: "0 0 32px rgba(20,224,184,0.28)", borderColor: "rgba(20,224,184,0.35)"}}>
                <img src="/legacy/site/assets/brand-logo.png" alt="LeeFun AI Hub" width="32" height="32"/>
              </div>

              
              <div className="network-node" style={{left: "calc(82% - 1.25rem)", top: "calc(12% - 1.25rem)", width: "2.5rem", height: "2.5rem"}} title="OpenAI">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M12 3a4.5 4.5 0 0 1 3.9 2.25l3.1 5.37a4.5 4.5 0 0 1-2.25 6.19l-3.1 1.79a4.5 4.5 0 0 1-4.5 0l-3.1-1.79A4.5 4.5 0 0 1 3.8 10.62L6.9 5.25A4.5 4.5 0 0 1 12 3Z"/>
                  <circle cx="12" cy="12" r="2.2"/>
                </svg>
              </div>
              <div className="network-node" style={{left: "calc(82% - 1.25rem)", top: "calc(31% - 1.25rem)", width: "2.5rem", height: "2.5rem"}} title="Anthropic">
                <span style={{fontSize: "0.78rem", fontWeight: "700", letterSpacing: "-0.04em"}}>A\</span>
              </div>
              <div className="network-node" style={{left: "calc(82% - 1.25rem)", top: "calc(50% - 1.25rem)", width: "2.5rem", height: "2.5rem"}} title="Gemini">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="#38bdf8">
                  <path d="M12 2c.4 5 4 8.6 9 9-5 .4-8.6 4-9 9-.4-5-4-8.6-9-9 5-.4 8.6-4 9-9Z"/>
                </svg>
              </div>
              <div className="network-node" style={{left: "calc(82% - 1.25rem)", top: "calc(69% - 1.25rem)", width: "2.5rem", height: "2.5rem"}} title="DeepSeek">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="#14e0b8">
                  <path d="M19 10c-1.5-3.5-5-5-8.5-4.5C7 6 4.5 9 4.5 12.5S7 18.5 11 18.5c3.5 0 6.5-2 8-5.5l-2.5-.5c-1 2-2.8 3-5.5 3-2.5 0-4-1.5-4-3.5S8.5 8.5 11 8.5c2.2 0 4 .9 5 2.5l3-1Z"/>
                </svg>
              </div>
              <div className="network-node" style={{left: "calc(82% - 1.25rem)", top: "calc(88% - 1.25rem)", width: "2.5rem", height: "2.5rem"}} title="Qwen / Llama">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M18 8c-2 0-3.5 2-6 5-2.5-3-4-5-6-5a4 4 0 0 0 0 8c2 0 3.5-2 6-5 2.5 3 4 5 6 5a4 4 0 0 0 0-8Z"/>
                </svg>
              </div>
            </div>
          </div>
          <div className="bento-body">
            <svg className="bento-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3"/>
              <circle cx="6" cy="12" r="3"/>
              <circle cx="18" cy="19" r="3"/>
              <line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/>
              <line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>
            </svg>
            <h3 className="font-heading bento-title" data-i18n="bento.c3.title">多路并发与智能容灾</h3>
            <p className="bento-desc" data-i18n="bento.c3.desc">企业账号池负载均衡，单路限流或抖动时毫秒级自动切流。</p>
          </div>
        </article>

        
        <article className="bento-card bento-col-1">
          <div className="bento-preview">
            <div className="calendar-widget">
              <div className="cal-head">
                <button id="cal-prev" type="button" className="cal-nav-btn" aria-label="Previous Month">‹</button>
                <span id="cal-month-label">December 2026</span>
                <button id="cal-next" type="button" className="cal-nav-btn" aria-label="Next Month">›</button>
              </div>
              <div id="cal-grid" className="cal-grid"></div>
              <div id="cal-usage-readout" style={{marginTop: "0.55rem", paddingTop: "0.45rem", borderTop: "1px solid var(--border)", fontSize: "0.7rem", color: "var(--muted-foreground)", display: "flex", justifyContent: "space-between"}}>
                <span>12月5日用量</span>
                <strong style={{color: "var(--foreground)"}}>4.2M · ¥38.60</strong>
              </div>
            </div>
          </div>
          <div className="bento-body">
            <svg className="bento-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>
            </svg>
            <h3 className="font-heading bento-title" data-i18n="bento.c4.title">透明用量与账单明细</h3>
            <p className="bento-desc" data-i18n="bento.c4.desc">每次请求精确到 Token 计数，实时查看消耗与成本。</p>
          </div>
        </article>
      </div>
    </section>

    
    <section id="quickstart" className="page-section container-shell reveal-block">
      <div className="section-header">
        <div className="section-badge-wrap">
          <span className="section-badge-spin" aria-hidden="true"></span>
          <span className="section-badge-inner" data-i18n="steps.badge">接入流程</span>
        </div>
        <h2 className="font-heading section-title" data-i18n="steps.title">三步开启 LeeFun AI Token 服务</h2>
        <p className="section-subtitle" data-i18n="steps.subtitle">无需自建服务器与维护渠道，注册即可获得企业级多模型调用能力。</p>
      </div>

      <div className="steps-grid">
        <article className="step-card">
          <div className="step-top">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect width="20" height="14" x="2" y="5" rx="2"/>
              <line x1="2" x2="22" y1="10" y2="10"/>
            </svg>
            <span className="step-number">1</span>
          </div>
          <h3 className="font-heading step-title" data-i18n="steps.s1.title">注册与按量充值</h3>
          <p className="step-desc" data-i18n="steps.s1.desc">支持微信、支付宝及企业对公打款，无月租门槛，额度永不过期。</p>
        </article>

        <article className="step-card">
          <div className="step-top">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="7.5" cy="15.5" r="5.5"/>
              <path d="m21 2-9.6 9.6"/>
              <path d="m15.5 7.5 3 3L22 7l-3-3"/>
            </svg>
            <span className="step-number">2</span>
          </div>
          <h3 className="font-heading step-title" data-i18n="steps.s2.title">创建 API 令牌</h3>
          <p className="step-desc" data-i18n="steps.s2.desc">一键生成多业务隔离 Key，可独立限制可用模型、额度与 IP 白名单。</p>
        </article>

        <article className="step-card">
          <div className="step-top">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="16 18 22 12 16 6"/>
              <polyline points="8 6 2 12 8 18"/>
            </svg>
            <span className="step-number">3</span>
          </div>
          <h3 className="font-heading step-title" data-i18n="steps.s3.title">替换 Base URL 即用</h3>
          <p className="step-desc" data-i18n="steps.s3.desc">将请求地址改为 api.leefun.top/v1，无缝适配 Cherry Studio、Cline 及业务代码。</p>
        </article>
      </div>

      
      <div className="quickstart-box">
        <div className="quickstart-head">
          <div className="demo-console-tabs">
            <button type="button" className="demo-tab is-active" data-code-tab="curl">cURL</button>
            <button type="button" className="demo-tab" data-code-tab="python">Python (OpenAI SDK)</button>
            <button type="button" className="demo-tab" data-code-tab="node">Node.js</button>
          </div>
          <button id="copy-code-btn" type="button" className="api-copy-btn">复制代码</button>
        </div>
        <pre id="quickstart-code" className="quickstart-code">{`curl https://api.leefun.top/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-leefun-your-api-key" \
  -d '{
    "model": "claude-opus-4-8",
    "messages": [{"role": "user", "content": "你好，介绍一下 LeeFun AI"}]
  }'`}</pre>
      </div>
    </section>

    
    <section id="pricing" className="page-section container-shell reveal-block">
      <div className="section-header">
        <div className="section-badge-wrap">
          <span className="section-badge-spin" aria-hidden="true"></span>
          <span className="section-badge-inner" data-i18n="pricing.badge">计费方案</span>
        </div>
        <h2 className="font-heading section-title" data-i18n="pricing.title">透明按量计费，灵活适配个人与企业</h2>
        <p className="section-subtitle" data-i18n="pricing.subtitle">无隐藏加价与强制包月，按实际 Token 消耗计费；团队与企业大客户享受阶梯折扣与独享专线。</p>
      </div>

      <div className="pricing-grid">
        <article className="pricing-card">
          <span className="pricing-badge" data-i18n="pricing.p1.badge">个人 / 开发者</span>
          <div>
            <h3 className="font-heading step-title" data-i18n="pricing.p1.title">按量随心充</h3>
            <div className="font-heading pricing-price">¥10 <span style={{fontSize: "0.85rem", fontWeight: "400", color: "var(--muted-foreground)"}}>起充 · 永不过期</span></div>
          </div>
          <ul className="pricing-list">
            <li><span className="pricing-check">✓</span><span>全站 100+ 主流模型全开放</span></li>
            <li><span className="pricing-check">✓</span><span>标准高并发池（最高 120 RPM）</span></li>
            <li><span className="pricing-check">✓</span><span>适配 Cherry Studio / Cline / Cursor</span></li>
            <li><span className="pricing-check">✓</span><span>微信 / 支付宝即时到账</span></li>
          </ul>
          <a href="#quickstart" className="pricing-cta" data-i18n="pricing.p1.cta">立即充值体验</a>
        </article>

        <article className="pricing-card is-featured">
          <span className="pricing-badge" data-i18n="pricing.p2.badge">最受欢迎 · 团队版</span>
          <div>
            <h3 className="font-heading step-title" data-i18n="pricing.p2.title">商业高并发专线</h3>
            <div className="font-heading pricing-price">官方倍率 <span style={{fontSize: "0.85rem", fontWeight: "400", color: "var(--muted-foreground)"}}>阶梯 7.5 折起</span></div>
          </div>
          <ul className="pricing-list">
            <li><span className="pricing-check">✓</span><span>独立企业高速路由通道，低至 120ms</span></li>
            <li><span className="pricing-check">✓</span><span>多成员分组 & 子 Key 配额分账管理</span></li>
            <li><span className="pricing-check">✓</span><span>99.95% SLA 保障 + 自动熔断切换</span></li>
            <li><span className="pricing-check">✓</span><span>支持企业对公打款与增值税专票</span></li>
          </ul>
          <a href="#quickstart" className="pricing-cta" data-i18n="pricing.p2.cta">开通团队控制台</a>
        </article>

        <article className="pricing-card">
          <span className="pricing-badge" data-i18n="pricing.p3.badge">政企 / 大客户</span>
          <div>
            <h3 className="font-heading step-title" data-i18n="pricing.p3.title">独享资源池与定制</h3>
            <div className="font-heading pricing-price">按需定制 <span style={{fontSize: "0.85rem", fontWeight: "400", color: "var(--muted-foreground)"}}>1v1 技术对接</span></div>
          </div>
          <ul className="pricing-list">
            <li><span className="pricing-check">✓</span><span>独享上游并发配额与专属出口 IP</span></li>
            <li><span className="pricing-check">✓</span><span>请求内容零留存隐私合规承诺</span></li>
            <li><span className="pricing-check">✓</span><span>支持私有 VPC 接入与定制模型路由</span></li>
            <li><span className="pricing-check">✓</span><span>7×24 专属技术群响应支持</span></li>
          </ul>
          <a href="https://fde.leefun.top/" target="_blank" rel="noopener" className="pricing-cta" data-i18n="pricing.p3.cta">联系商务顾问</a>
        </article>
      </div>
    </section>

    
    <section className="page-section container-shell reveal-block">
      <div className="cta-banner">
        <div className="cta-lamp-left" aria-hidden="true"></div>
        <div className="cta-lamp-right" aria-hidden="true"></div>
        <div className="cta-lamp-glow" aria-hidden="true"></div>

        <h2 className="font-heading cta-title" data-i18n="cta.title">开启稳定高效的 AI Token 服务</h2>
        <p className="cta-subtitle" data-i18n="cta.subtitle">
          一个 Key 连接全球顶尖大模型，告别封号与跨境支付烦恼，让你的 AI 业务全天候稳定运行。
        </p>
        <a href="#quickstart" className="btn-cta-blue">
          <span data-i18n="cta.button">获取 API Key 开始接入</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14"/>
            <path d="m12 5 7 7-7 7"/>
          </svg>
        </a>
      </div>
    </section>
  </main>

  
  <footer className="site-footer">
    <div className="footer-top-pill" aria-hidden="true"></div>

    <div className="footer-grid">
      <div>
        <div className="footer-brand-row">
          <img src="/legacy/site/assets/brand-logo.png" alt="LeeFun AI" width="28" height="28"/>
          <span className="font-heading" style={{fontSize: "1.125rem"}}>LeeFun AI</span>
        </div>
        <p className="footer-tagline" data-i18n="footer.tagline">企业级多模型 AI Token 枢纽与智能算力分发平台。</p>
        <p className="footer-tagline">
          <span data-i18n="footer.builtBy">由</span>
          <a href="https://fde.leefun.top/" target="_blank" rel="noopener" style={{textDecoration: "underline", textUnderlineOffset: "3px"}}>栗方科技 · LeeFun AI</a>
          <span data-i18n="footer.builtSuffix">提供运营服务</span>
        </p>
      </div>

      <div>
        <h3 className="footer-col-title" data-i18n="footer.aboutTitle">产品与服务</h3>
        <ul className="footer-links">
          <li><a href="#demo" data-i18n="footer.aboutDetail">控制台演示</a></li>
          <li><a href="#capabilities" data-i18n="footer.aboutCap">核心能力</a></li>
          <li><a href="#pricing" data-i18n="footer.aboutPricing">透明计费方案</a></li>
          <li><a href="#quickstart" data-i18n="footer.aboutQuick">三步快速接入</a></li>
        </ul>
      </div>

      <div>
        <h3 className="footer-col-title" data-i18n="footer.docsTitle">接入指南</h3>
        <ul className="footer-links">
          <li><a href="#quickstart" data-i18n="footer.docsQuickstart">OpenAI 协议替换</a></li>
          <li><a href="#capabilities" data-i18n="footer.docsModels">可用模型清单</a></li>
          <li><a href="#pricing" data-i18n="footer.docsInvoice">企业发票与对公</a></li>
        </ul>
      </div>

      <div>
        <h3 className="footer-col-title" data-i18n="footer.ecoTitle">官方生态</h3>
        <ul className="footer-links">
          <li>
            <a href="https://fde.leefun.top/" target="_blank" rel="noopener">
              栗方科技 FDE
              <span className="footer-eco-desc" data-i18n="footer.ecoFde">现场部署工程师 · 让 AI 真正用进企业</span>
            </a>
          </li>
          <li>
            <a href="#capabilities">
              LeeFun Token API
              <span className="footer-eco-desc" data-i18n="footer.ecoRelay">统一多模型接口 api.leefun.top/v1</span>
            </a>
          </li>
        </ul>
      </div>
    </div>

    <div className="footer-bottom">
      <span data-i18n="footer.copyright">© 2026 LeeFun AI (栗方科技). 保留所有权利。</span>
    </div>

    <div id="footer-wordmark" className="footer-wordmark-wrap" aria-hidden="true">
      <svg className="footer-wordmark-svg" viewBox="0 0 360 100" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="wordmarkGradient" gradientUnits="userSpaceOnUse" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#14e0b8"/>
            <stop offset="50%" stopColor="#00d2ff"/>
            <stop offset="100%" stopColor="#0284c7"/>
          </linearGradient>
          <radialGradient id="wordmarkMaskGrad" gradientUnits="userSpaceOnUse" cx="180" cy="50" r="75">
            <stop offset="0%" stopColor="white" stopOpacity="0.95"/>
            <stop offset="100%" stopColor="black" stopOpacity="0"/>
          </radialGradient>
          <mask id="wordmarkRevealMask">
            <rect x="0" y="0" width="360" height="100" fill="url(#wordmarkMaskGrad)"/>
          </mask>
        </defs>
        <text
          x="50%"
          y="54%"
          textAnchor="middle"
          dominantBaseline="middle"
          fill="transparent"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="0.35"
          style={{fontFamily: "Helvetica, Arial, sans-serif", fontSize: "56px", fontWeight: "700", letterSpacing: "0.03em"}}
        >LEEFUN AI</text>
        <text
          id="wordmark-hover-text"
          x="50%"
          y="54%"
          textAnchor="middle"
          dominantBaseline="middle"
          fill="transparent"
          stroke="url(#wordmarkGradient)"
          strokeWidth="0.65"
          mask="url(#wordmarkRevealMask)"
          opacity="0"
          style={{fontFamily: "Helvetica, Arial, sans-serif", fontSize: "56px", fontWeight: "700", letterSpacing: "0.03em", transition: "opacity 0.25s ease"}}
        >LEEFUN AI</text>
      </svg>
    </div>
  </footer>

  
  <button id="back-to-top" type="button" className="back-to-top" aria-label="回到顶部">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m18 15-6-6-6 6"/>
    </svg>
  </button>

  
  <div id="invoice-modal" className="invoice-modal" role="dialog" aria-modal="true" aria-labelledby="invoice-title" hidden>
    <div className="invoice-backdrop" data-invoice-close></div>
    <div className="invoice-panel liquid-glass" role="document">
      <div className="invoice-head">
        <div>
          <h2 id="invoice-title" className="font-heading invoice-title" data-i18n="invoice.title">企业开票</h2>
          <p className="invoice-subtitle" data-i18n="invoice.subtitle">微信扫码，提交开票信息</p>
        </div>
        <button type="button" className="icon-btn" aria-label="关闭" data-invoice-close>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
          </svg>
        </button>
      </div>

      <div className="invoice-body">
        <div className="invoice-qr has-image" id="invoice-qr">
          <img src="/legacy/site/assets/invoice-qr.png" alt="企业开票二维码：微信扫码添加开票专员" width="172" height="172" loading="lazy"/>
        </div>
        <p className="invoice-qr-hint" data-i18n="invoice.qrHint">微信扫码添加开票专员，备注「开票 + 订单号」</p>

        <ol className="invoice-steps">
          <li><span className="step-no">1</span><span data-i18n="invoice.step1">添加后发送：订单号 + 发票抬头（个人或企业）</span></li>
          <li><span className="step-no">2</span><span data-i18n="invoice.step2">企业专票再补：纳税人识别号、开户行及账号、注册地址与电话</span></li>
          <li><span className="step-no">3</span><span data-i18n="invoice.step3">支持增值税普通发票 / 专用发票，电子发票发送至你预留的邮箱</span></li>
          <li><span className="step-no">4</span><span data-i18n="invoice.step4">提交后 1–3 个工作日开具，开票金额以实际到账金额为准</span></li>
        </ol>

        <p className="invoice-note" data-i18n="invoice.note">需要合同用印、对公转账或纸质专票，请在添加后直接说明。</p>
      </div>
    </div>
  </div>

  
  <div id="login-modal" className="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title" hidden>
    <div className="login-backdrop" data-login-close></div>
    <div className="login-panel liquid-glass" role="document">
      <div className="login-head">
        <div>
          <h2 id="login-title" className="font-heading login-title">登录 LeeFun AI</h2>
          <p id="login-subtitle" className="login-subtitle">网关账号 · 令牌与配额控制台</p>
        </div>
        <button type="button" className="icon-btn" aria-label="关闭登录窗口" data-login-close>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
          </svg>
        </button>
      </div>

      <div id="login-alert" className="login-alert" data-kind="error" hidden></div>

      <form id="login-form" className="login-form" novalidate>
        <div className="login-field">
          <label className="login-label" htmlFor="login-username">用户名</label>
          <input id="login-username" name="username" type="text" className="login-input" placeholder="请输入网关账号" autoComplete="username" spellCheck="false"/>
        </div>

        <div className="login-field">
          <div className="login-label-row">
            <label className="login-label" htmlFor="login-password">密码</label>
            <a id="login-forgot" href="/forgot-password" className="login-link">忘记密码？</a>
          </div>
          <div className="login-password-wrap">
            <input id="login-password" name="password" type="password" className="login-input" placeholder="请输入登录密码" autoComplete="current-password"/>
            <button id="login-eye" type="button" className="login-eye" aria-label="显示密码">
              <svg className="login-eye-show" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
              <svg className="login-eye-hide" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" hidden><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/></svg>
            </button>
          </div>
        </div>

        <div id="login-turnstile" className="login-turnstile"></div>

        <button id="login-submit" type="submit" className="login-submit">
          <span id="login-submit-label">登录</span>
          <span id="login-submit-spinner" className="login-spinner" hidden></span>
        </button>
      </form>

      <form id="login-2fa-form" className="login-form" novalidate hidden>
        <div className="login-field">
          <label className="login-label" htmlFor="login-2fa-code">动态验证码</label>
          <input id="login-2fa-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength="6" className="login-input login-input-code" placeholder="000000"/>
        </div>
        <p className="login-hint">该账号已开启动态口令保护，请输入认证器中的 6 位验证码。</p>
        <button id="login-2fa-submit" type="submit" className="login-submit">
          <span id="login-2fa-label">验证并登录</span>
          <span id="login-2fa-spinner" className="login-spinner" hidden></span>
        </button>
        <button id="login-2fa-back" type="button" className="login-back">返回重新登录</button>
      </form>

      <div className="login-foot">
        <span>还没有账号？<a id="login-register" href="/register" className="login-link">立即注册</a></span>
        <div className="login-foot-links">
          <a id="login-passkey" href="/login" className="login-link">通行密钥 / 第三方登录</a>
          <a id="login-terms" href="/about" className="login-link">服务条款</a>
        </div>
        <p className="login-security">登录凭据经本域网关直接校验，密码以 RSA-OAEP 加密传输，不经过任何第三方服务器。</p>
      </div>
    </div>
  </div>

  
  
  

  
    </>
  )
}
