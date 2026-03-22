const load = async ({ fetch }) => {
  const res = await fetch("/api/games");
  const data = await res.json();
  return data;
};
export {
  load
};
