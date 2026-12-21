import { ArrowRight, Briefcase, ChevronDown, LifeBuoy, ShoppingBag, Stethoscope, UtensilsCrossed } from "lucide-react";
import { appUrl, pilotMode } from "@/lib/env";
import { SEO } from "@/lib/seo";
import Link from "next/link";
import { DarkTheme } from "@/components/Providers";
import type { Locale } from "@/lib/i18n";
import { privacyCopy } from "@/lib/privacy-copy";
import { siteCopy } from "@/lib/site-copy";
import { AgentFlow } from "./AgentFlow";
import { HeroScene } from "./HeroScene";
import "./marketing.css";
import { PhoneDemo } from "./PhoneDemo";
import { QuickRequest } from "./QuickRequest";
import { Reveal } from "./Reveal";
import { ModeButton } from "./SiteControls";

const SERVICE_ICONS = [UtensilsCrossed, Stethoscope, Briefcase, ShoppingBag, LifeBuoy];

/** The marketing site. It introduces the desk and sends visitors to the request app. */
export function Landing({ locale }: { locale: Locale }) {
  const t = siteCopy[locale];
  const planHref = (index: number) => `${t.nav.request}${index === 2 ? "?plan=VIP_WEEKLY" : ""}`;

  const faqItems = pilotMode() ? t.pilot.faq : t.faq.items;
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: "K-Concierge AI",
        serviceType: "Restaurant reservation concierge",
        areaServed: { "@type": "Country", name: "South Korea" },
        url: appUrl() + (locale === "ko" ? "/ko" : "/"),
        description: SEO[locale === "ko" ? "ko" : "en"].description,
        availableLanguage: ["en", "ko", "ja", "zh"],
      },
      { "@type": "FAQPage", mainEntity: faqItems.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) },
    ],
  };

  return (
    <div className="mk" lang={locale}>
      {/* Structured data: tells search engines what the service is and repeats the questions answered on this page. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <header className="mk-nav">
        <div className="mk-nav__inner">
          <Link href={t.nav.home} className="mk-logo">
            <span className="mk-logo__mark" aria-hidden="true">K</span>
            K-Concierge
          </Link>
          <nav className="mk-nav__links" aria-label="Sections">
            <a href="#services">{t.nav.services}</a>
            <a href="#how">{t.nav.how}</a>
            <a href="#pricing">{t.nav.pricing}</a>
            <a href="#faq">{t.nav.faq}</a>
          </nav>
          <div className="mk-nav__end">
            <Link href={t.nav.otherLocaleHref} className="mk-nav__lang" hrefLang={locale === "en" ? "ko" : "en"}>
              {t.nav.otherLocale}
            </Link>
            <ModeButton label={t.nav.mode} />
            <Link href={t.nav.request} className="mk-btn mk-btn--solid mk-btn--sm">
              {t.nav.cta}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mk-hero">
          <HeroScene chips={t.hero.chips} />
          <div className="mk-hero__copy">
            <h1 className="mk-hero__title">
              <span>{t.hero.title[0]}</span>
              <span>{t.hero.title[1]}</span>
            </h1>
            <p className="mk-hero__lead">{pilotMode() ? t.pilot.heroLead : t.hero.lead}</p>
            <div className="mk-hero__actions">
              <Link href={t.nav.request} className="mk-btn mk-btn--solid">
                {t.hero.primary}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <a href="#how" className="mk-btn mk-btn--glass">
                {t.hero.secondary}
              </a>
            </div>
          </div>
          <a href="#demo" className="mk-hero__scroll" aria-label={t.hero.scroll}>
            <ChevronDown size={22} aria-hidden="true" />
          </a>
        </section>

        <section id="demo" className="mk-section mk-split">
          <div className="mk-split__copy">
            <Reveal>
              <h2 className="mk-h2">{t.demo.title}</h2>
              <p className="mk-lead">{t.demo.lead}</p>
            </Reveal>
            <ol className="mk-points">
              {t.demo.points.map((point, index) => (
                <Reveal as="li" key={point.title} delay={120 + index * 90}>
                  <span className="mk-points__n">{index + 1}</span>
                  <div>
                    <h3>{point.title}</h3>
                    <p>{point.body}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
          <Reveal className="mk-split__visual" delay={150}>
            <PhoneDemo copy={t.demo.phone} />
          </Reveal>
        </section>

        <section id="services" className="mk-section">
          <Reveal className="mk-head">
            <h2 className="mk-h2">{t.services.title}</h2>
            <p className="mk-lead">{t.services.lead}</p>
          </Reveal>
          <div className="mk-bento">
            {t.services.items.map((item, index) => {
              const Icon = SERVICE_ICONS[index];
              return (
                <Reveal as="article" key={item.title} delay={index * 80} className={`mk-tile mk-tile--${index + 1}`}>
                  <span className="mk-tile__icon">
                    <Icon size={26} aria-hidden="true" />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <span className="mk-tile__example">“{item.example}”</span>
                </Reveal>
              );
            })}
          </div>
        </section>

        <DarkTheme>
          <section id="how" className="mk-ink">
            <div className="mk-ink__inner">
              <Reveal className="mk-head mk-head--center">
                <h2 className="mk-h2">{t.agents.title}</h2>
                <p className="mk-lead">{t.agents.lead}</p>
              </Reveal>
              <Reveal delay={120}>
                <AgentFlow copy={t.agents} />
              </Reveal>
              <div className="mk-safety">
                {t.agents.safety.map((item, index) => (
                  <Reveal as="article" key={item.title} delay={index * 90} className="mk-safety__card">
                    <span className="mk-safety__n">{String(index + 1).padStart(2, "0")}</span>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        </DarkTheme>

        <section id="pricing" className="mk-section">
          <Reveal className="mk-head mk-head--center">
            <h2 className="mk-h2">{t.pricing.title}</h2>
            <p className="mk-lead">{pilotMode() ? t.pilot.pricingNote : t.pricing.lead}</p>
          </Reveal>
          <div className="mk-plans">
            {t.pricing.plans.map((plan, index) => (
              <Reveal as="article" key={plan.name} delay={index * 90} className={`mk-plan${plan.featured ? " mk-plan--featured" : ""}`}>
                <h3>{plan.name}</h3>
                <p className="mk-plan__price">
                  <strong>{plan.price}</strong>
                  <span>{plan.unit}</span>
                </p>
                <p className="mk-plan__body">{plan.body}</p>
                <Link href={planHref(index)} className={`mk-btn ${plan.featured ? "mk-btn--solid" : "mk-btn--outline"}`}>
                  {plan.cta}
                </Link>
              </Reveal>
            ))}
          </div>
          <p className="mk-note">{t.pricing.note}</p>
        </section>

        <section id="faq" className="mk-section mk-faq">
          <Reveal>
            <h2 className="mk-h2">{t.faq.title}</h2>
          </Reveal>
          <div className="mk-faq__list">
            {faqItems.map((item, index) => (
              <Reveal key={item.q} delay={index * 60}>
                <details className="mk-qa">
                  <summary>
                    {item.q}
                    <ChevronDown size={20} aria-hidden="true" />
                  </summary>
                  <p>{item.a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </section>
      </main>

      <footer className="mk-end">
        <span className="mk-orb mk-orb--a" aria-hidden="true" />
        <span className="mk-orb mk-orb--c" aria-hidden="true" />
        <Reveal className="mk-end__cta">
          <h2 className="mk-end__title">
            <span>{t.cta.title[0]}</span>
            <span>{t.cta.title[1]}</span>
          </h2>
          {pilotMode() ? (
            // The pilot needs a day, a time and a head count, which the full form asks for.
            <div className="mk-hero__actions">
              <Link href={t.nav.request} className="mk-btn mk-btn--solid">
                {t.hero.primary}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <QuickRequest locale={locale} copy={t.quick} fullHref={t.nav.request} />
          )}
          <p className="mk-end__install">{t.footer.install}</p>
        </Reveal>
        <div className="mk-end__bar">
          <span>© 2026 {t.footer.rights}</span>
          <nav aria-label="Footer">
            <a href="#services">{t.nav.services}</a>
            <a href="#pricing">{t.nav.pricing}</a>
            <a href="#faq">{t.nav.faq}</a>
            <Link href={privacyCopy[locale].href}>{privacyCopy[locale].title}</Link>
            <Link href="/admin">{t.footer.operator}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
