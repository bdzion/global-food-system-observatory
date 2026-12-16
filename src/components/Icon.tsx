const drawings = {
  arrow: "M4 12h16m-6-6 6 6-6 6",
  book: "M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M5 5l14 14M5 19 19 5",
  calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
  map: "M2 5l7-2 6 3 7-2v15l-7 2-6-3-7 2Zm7-2v15m6-12v15",
  table: "M3 4h18v16H3zM3 9h18M3 14h18M11 9v11",
  link: "M9 15l6-6m-8 2-2 2a4.25 4.25 0 0 0 6 6l2-2m-2-10 2-2a4.25 4.25 0 0 1 6 6l-2 2",
  download: "M12 3v12M7 10l5 5 5-5M4 16v5h16v-5",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8h.01",
  reset: "M3 12a9 9 0 1 0 3-6l-3 3m0-6v6h6",
  check: "M4 12l5 5L20 6",
};
export function Icon({ name }: { name: keyof typeof drawings }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={drawings[name]}/></svg>;
}
