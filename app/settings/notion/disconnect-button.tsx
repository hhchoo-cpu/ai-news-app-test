"use client";

// 팀 공용 연결이라 실수로 누르지 않도록 한 번 더 확인한다.
export function DisconnectButton() {
  return (
    <form
      action="/api/notion/disconnect"
      method="post"
      onSubmit={(event) => {
        if (!window.confirm("노션 연결을 해제할까요? 해제하면 다시 연결할 때까지 뉴스를 저장할 수 없습니다.")) {
          event.preventDefault();
        }
      }}
    >
      <button
        type="submit"
        className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        연결 해제
      </button>
    </form>
  );
}
