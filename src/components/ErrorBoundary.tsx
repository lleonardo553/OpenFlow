import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || String(error),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[OpenFlow ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            backgroundColor: '#0b0c10',
            color: '#f4f4f5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            fontFamily: 'Inter, system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '520px',
              width: '100%',
              backgroundColor: '#131620',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '16px',
              padding: '24px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '18px', color: '#00e5ff' }}>
              OpenFlow v1.0 — Recuperação de Erro
            </h2>
            <p style={{ fontSize: '13px', color: '#a1a1aa', marginTop: '8px' }}>
              Ocorreu um erro inesperado ao renderizar o editor no navegador:
            </p>
            <pre
              style={{
                backgroundColor: '#0b0c10',
                padding: '12px',
                borderRadius: '8px',
                fontSize: '12px',
                color: '#fda4af',
                overflowX: 'auto',
                whiteSpace: 'pre-wrap',
              }}
            >
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: '14px',
                padding: '10px 18px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#00e5ff',
                color: '#000',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Recarregar OpenFlow
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
