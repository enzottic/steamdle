import { json } from "@sveltejs/kit";
const GET = async ({ url, platform }) => {
  try {
    const res = await platform?.env.STEAMDLE.get("games");
    if (res == null) {
      return json({ error: "Failed to get games" }, { status: 500 });
    }
    const games = JSON.parse(res);
    const keys = Object.keys(games);
    const randomKeyOne = keys[Math.floor(Math.random() * keys.length)];
    const randomKeyTwo = keys[Math.floor(Math.random() * keys.length)];
    const gameOne = games[randomKeyOne];
    const gameTwo = games[randomKeyTwo];
    return json({ gameOne, gameTwo });
  } catch (error) {
    console.log("oh naurrr");
    return json({ error: "Failed to retrieve data" }, { status: 500 });
  }
};
export {
  GET
};
