import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Church,
  HeartHandshake,
  Layers3,
  MessageCircle,
  ShieldCheck,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ThemeSwitcher } from '../shared/components/ThemeSwitcher'

const capabilities = [
  {
    icon: UsersRound,
    title: 'People and membership',
    description: 'Keep member records, contact details, roles and branch connections organized in one place.',
  },
  {
    icon: CalendarDays,
    title: 'Events and attendance',
    description: 'Plan gatherings, create attendance sessions and understand participation over time.',
  },
  {
    icon: Wallet,
    title: 'Finance and accountability',
    description: 'Record income and expenditure, manage budget requests and review financial activity.',
  },
  {
    icon: MessageCircle,
    title: 'Communication and engagement',
    description: 'Coordinate announcements, notifications and member follow-up from your workspace.',
  },
  {
    icon: Layers3,
    title: 'Branches and structure',
    description: 'Organize your church or fellowship across branches, departments and leadership teams.',
  },
  {
    icon: BarChart3,
    title: 'Reports and insights',
    description: 'Bring key organizational information together to support better decisions.',
  },
]

const steps = [
  ['Set up your organization', 'Create your organization profile and establish its structure.'],
  ['Bring your people together', 'Organize members, branches, departments and leadership responsibilities.'],
  ['Manage the work in one place', 'Coordinate activities, attendance, finances and communication.'],
]

export function PublicHomePage() {
  return (
    <div className="landing-page">
      <header className="landing-header">
        <Link aria-label="Gatherly home" className="landing-brand" to="/">
          <img alt="" className="brand-mark" src="/brand/gatherly-logo.png" />
          <span>Gatherly</span>
        </Link>
        <nav aria-label="Main navigation" className="landing-nav">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className="landing-header-actions">
          <ThemeSwitcher />
          <Link className="landing-login" to="/login">Sign in</Link>
          <Link className="button button--primary landing-header-cta" to="/register">
            Get started <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </div>
      </header>

      <main>
        <section aria-labelledby="landing-title" className="landing-hero">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow"><Church aria-hidden="true" size={15} /> A workspace for your community</span>
            <h1 id="landing-title">Bring your church community <span>together.</span></h1>
            <p className="landing-lead">
              Gatherly helps churches and campus fellowships organize their people,
              coordinate activities and manage everyday operations in one connected workspace.
            </p>
            <div className="landing-hero-actions">
              <Link className="button button--primary landing-primary-cta" to="/register">
                Get started <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <Link className="button button--secondary landing-secondary-cta" to="/login">
                Sign in to your workspace
              </Link>
            </div>
            <div className="landing-trust-line">
              <ShieldCheck aria-hidden="true" size={17} />
              <span>Designed for churches, ministries and campus fellowships</span>
            </div>
          </div>

          <div aria-label="Illustration of the Gatherly workspace" className="landing-visual">
            <div className="landing-visual-orbit landing-visual-orbit--one" />
            <div className="landing-visual-orbit landing-visual-orbit--two" />
            <div className="landing-preview">
              <div className="landing-preview-top">
                <div className="landing-preview-brand">
                  <img alt="" src="/brand/gatherly-logo.png" />
                  <span>Gatherly</span>
                </div>
                <span className="landing-preview-status"><span /> Workspace</span>
              </div>
              <div className="landing-preview-welcome">
                <span>YOUR COMMUNITY, CONNECTED</span>
                <strong>Everything working together.</strong>
              </div>
              <div className="landing-preview-stats">
                <div><span className="landing-preview-icon"><UsersRound size={16} /></span><small>People</small><strong>Members</strong></div>
                <div><span className="landing-preview-icon landing-preview-icon--gold"><CalendarDays size={16} /></span><small>Gather</small><strong>Events</strong></div>
                <div><span className="landing-preview-icon landing-preview-icon--blue"><BarChart3 size={16} /></span><small>Understand</small><strong>Reports</strong></div>
              </div>
              <div className="landing-preview-bottom">
                <div className="landing-preview-avatars" aria-hidden="true"><span>G</span><span>F</span><span>C</span><span>+</span></div>
                <span>One connected community</span>
                <CheckCircle2 aria-hidden="true" size={17} />
              </div>
            </div>
            <div className="landing-float-card landing-float-card--top"><span><HeartHandshake size={17} /></span><div><strong>People first</strong><small>Built around community</small></div></div>
            <div className="landing-float-card landing-float-card--bottom"><span><ShieldCheck size={17} /></span><div><strong>Organized with clarity</strong><small>Structure for every branch</small></div></div>
          </div>
        </section>

        <section aria-label="Gatherly overview" className="landing-intro-strip">
          <p>One workspace for the work behind a thriving community.</p>
          <span><CheckCircle2 size={16} /> People</span>
          <span><CheckCircle2 size={16} /> Activities</span>
          <span><CheckCircle2 size={16} /> Administration</span>
        </section>

        <section aria-labelledby="features-title" className="landing-section" id="features">
          <div className="landing-section-heading">
            <span className="landing-eyebrow">WHAT YOU CAN DO</span>
            <h2 id="features-title">The essentials of community management, <span>connected.</span></h2>
            <p>Spend less time coordinating scattered information and more time serving your community.</p>
          </div>
          <div className="landing-feature-grid">
            {capabilities.map(({ icon: Icon, title, description }) => (
              <article className="landing-feature-card" key={title}>
                <span className="landing-feature-icon"><Icon aria-hidden="true" size={21} /></span>
                <h3>{title}</h3>
                <p>{description}</p>
                <ChevronRight aria-hidden="true" className="landing-feature-arrow" size={18} />
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="workflow-title" className="landing-workflow" id="how-it-works">
          <div className="landing-workflow-copy">
            <span className="landing-eyebrow">A CLEARER WAY TO WORK</span>
            <h2 id="workflow-title">From scattered tasks to <span>shared direction.</span></h2>
            <p>Give your leaders and teams a common place to coordinate the work that keeps your community moving.</p>
            <Link className="landing-text-link" to="/register">Start organizing with Gatherly <ArrowRight size={17} /></Link>
          </div>
          <div className="landing-steps">
            {steps.map(([title, description], index) => (
              <article className="landing-step" key={title}>
                <span className="landing-step-number">0{index + 1}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
                <CheckCircle2 aria-hidden="true" size={19} />
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="landing-cta-title" className="landing-final-cta">
          <div>
            <span className="landing-eyebrow">MAKE ROOM FOR WHAT MATTERS</span>
            <h2 id="landing-cta-title">Your community deserves a more connected way to work.</h2>
            <p>Bring your organization’s people, activities and administration into one workspace.</p>
          </div>
          <Link className="button landing-final-button" to="/register">Get started <ArrowRight size={18} /></Link>
        </section>
      </main>

      <footer className="landing-footer">
        <Link aria-label="Gatherly home" className="landing-brand" to="/">
          <img alt="" className="brand-mark" src="/brand/gatherly-logo.png" />
          <span>Gatherly</span>
        </Link>
        <span>Helping communities stay connected and organized.</span>
        <div><Link to="/login">Sign in</Link><Link to="/platform/login">Platform administration</Link></div>
      </footer>
    </div>
  )
}
