export const CHAVE_TEMA = "tema";

/** Lê o tema salvo e aplica antes da página aparecer (evita piscar). Vai no <head>. */
export const SCRIPT_TEMA = `try{if(localStorage.getItem("${CHAVE_TEMA}")==="claro"){document.documentElement.classList.add("tema-claro");var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content","#f6f4fe")}}catch(e){}`;
