import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * 그리기 오류 울타리: 안쪽에서 예외가 나도 그 부분만 안내로 바꾼다. React 는 잡지 않은 그리기 오류가 나면 앱 전체를 내리는데,
 * 이 앱은 한 창의 문서 하나에 여섯 화면을 모두 그리므로(한 화면의 오류로 전부 사라진다) 상단바·화면마다 따로 막는다.
 */
export class Guard extends Component<{ readonly name: string; readonly children: ReactNode }, { readonly error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn(`${this.props.name} 그리기 오류: ${error.message}`, info.componentStack);
  }

  override render() {
    if (this.state.error === null) {
      return this.props.children;
    }
    return (
      <div className="callout err" role="alert" style={{ margin: 12 }}>
        <span>
          {this.props.name}을(를) 그리지 못했습니다: {this.state.error.message} — 새로고침해 보세요.
        </span>
      </div>
    );
  }
}
