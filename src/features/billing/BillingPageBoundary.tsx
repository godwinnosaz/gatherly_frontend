import { Component, type ErrorInfo, type ReactNode } from 'react'
import { LifeBuoy, RefreshCw } from 'lucide-react'

interface Props { children: ReactNode }
interface State { hasError: boolean }

export class BillingPageBoundary extends Component<Props, State> {
  override state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Gatherly billing page render failed.', {
      message: error.message,
      componentStack: info.componentStack,
    })
  }

  override render() {
    if (this.state.hasError) {
      return (
        <main className="billing-page billing-crash-fallback" role="alert">
          <section className="card card--padded">
            <div className="billing-crash-icon"><LifeBuoy aria-hidden="true" size={24} /></div>
            <h1>Billing is temporarily unavailable</h1>
            <p>The billing screen encountered an unexpected response or display error. Your subscription and payment records have not been changed by this error.</p>
            <p className="gatherly-muted">Refresh the page to retry loading the latest information from Gatherly. If the problem continues, contact support and include the time it occurred.</p>
            <button className="button button--primary" onClick={() => window.location.reload()} type="button">
              <RefreshCw aria-hidden="true" size={16} /> Reload billing
            </button>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}
