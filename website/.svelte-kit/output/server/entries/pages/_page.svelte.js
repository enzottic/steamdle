import { e as escape_html, a as attr } from "../../chunks/index.js";
import { p as page } from "../../chunks/index2.js";
function _page($$renderer, $$props) {
  $$renderer.component(($$renderer2) => {
    let gameOne = page.data.gameOne;
    let gameTwo = page.data.gameTwo;
    let currentStreak = 0;
    let gameTwoCount = "";
    let resultText = "";
    $$renderer2.push(`<h1>Steamdle Mode!</h1> <div><h2>Current Streak: ${escape_html(currentStreak)}</h2> <div><p>Game One: ${escape_html(gameOne.name)}</p> <p>${escape_html(gameOne.ccu.toLocaleString())}</p></div> <div><p>Game Two: ${escape_html(gameTwo.name)}</p> <p>${escape_html(gameTwoCount)}</p> <button${attr("disabled", false, true)}>Higher</button> <button${attr("disabled", false, true)}>Lower</button></div> <p>${escape_html(resultText)}</p></div>`);
  });
}
export {
  _page as default
};
