import { Component } from 'react';

export default class RouteErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Error al renderizar una ruta:', error, info);
  }

  retry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <section className="state state--error" role="alert">
          <p className="state__title">Algo salió mal en esta pantalla</p>
          <div className="form__actions">
            <button type="button" className="btn btn--secondary" onClick={this.retry}>Reintentar</button>
            <button type="button" className="btn btn--primary" onClick={this.props.onHome}>
              Volver al inicio
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
