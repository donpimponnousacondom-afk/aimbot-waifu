const paths={
 play:'<path d="M6 4v16l14-8Z" fill="currentColor"/>',pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
 time:'<circle cx="12" cy="13" r="8"/><path d="M10 2h4m-2 0v3m6 2 2-2m-8 8 2-4"/>',
 full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
 trophy:'<path d="M7 4h10v6a5 5 0 1 1-10 0Zm0 2H3v2q0 4 5 4m9-6h4v2q0 4-5 4m-4 3v5m-4 0h8"/>',
 vol:'<path d="M3 9h4l5-4v14l-5-4H3Zm13 0q3 3 0 6m3-9q5 6 0 12"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5"/>',
 settings:'<circle cx="12" cy="12" r="3.1"/><path d="m9.5 4 1-2h3l1 2 2.5 1.5 2.4-.1 1.5 2.8-1.4 2.1v3.4l1.4 2.1-1.5 2.8-2.4-.1-2.5 1.5-1 2h-3l-1-2L7 18.5l-2.4.1-1.5-2.8 1.4-2.1v-3.4L3.1 8.2l1.5-2.8 2.4.1z"/>',
 left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 levels:'<path d="M4 18V13M11.5 18V8M19 18V4" stroke-width="3.6"/>',
 check:'<path d="m5 12 4 4 10-10" stroke-width="3.3"/>',
 heart:'<path d="M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5Z" fill="currentColor"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.5Q12 12 12 13.5m0 3h0"/>',
 cross:'<circle cx="12" cy="12" r="8"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
 close:'<path d="M6 6l12 12M6 18 18 6"/>',
 retry:'<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
 share:'<path d="M12 15V3m-4 4 4-4 4 4M5 11H3v10h18V11h-2"/>'
}
export const icon=name=>'<svg width="24" height="24" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>'
export function fillIcons(){document.querySelectorAll('i[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))}
