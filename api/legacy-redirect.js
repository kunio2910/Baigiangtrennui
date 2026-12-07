const contentStore = require("../lib/content-store");
const { assignContentRouteSlugs, contentPath } = require("./detail-page").helpers;

const CATEGORY_PATHS = {
  saints: "cac-thanh",
  churches: "nha-tho",
  articles: "bai-viet",
  events: "su-kien",
  prayers: "cau-nguyen",
  catechism: "giao-ly",
};

function finish(res, statusCode, body = "") {
  res.statusCode = statusCode;
  res.setHeader("Cache-Control", statusCode === 404 ? "no-store" : "public, s-maxage=300, stale-while-revalidate=3600");
  if (statusCode >= 400) res.setHeader("X-Robots-Tag", "noindex");
  res.end(body);
}

function redirect(res, location) {
  res.statusCode = 308;
  res.setHeader("Location", location);
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.end();
}

function pageNumber(value) {
  if (value === undefined || value === "") return 1;
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : null;
}

function decodeQuery(value) {
  try {
    return decodeURIComponent(String(value || ""));
  } catch (error) {
    return "";
  }
}

async function redirectCategory(query, res) {
  const path = CATEGORY_PATHS[String(query.type || "saints")];
  const page = pageNumber(query.page);
  if (!path || page === null) {
    finish(res, 404);
    return;
  }
  redirect(res, `/${path}${page > 1 ? `?page=${page}` : ""}`);
}

async function redirectDetail(query, res) {
  const type = String(query.type || "");
  if (!CATEGORY_PATHS[type]) {
    finish(res, 404);
    return;
  }

  const items = assignContentRouteSlugs((await contentStore.query("type", type)).map(item => ({ ...item })));
  const id = String(query.id || "");
  const slug = decodeQuery(query.slug);
  const item = items.find((candidate) => {
    if (candidate.status === "unactived") return false;
    if (id && candidate.id === id) return true;
    if (!slug) return false;
    return contentPath(type, candidate).split("/").pop() === slug;
  });

  if (!item) {
    finish(res, 404);
    return;
  }

  redirect(res, contentPath(type, item));
}

module.exports = async function handler(req, res) {
  if (req.method && !["GET", "HEAD"].includes(req.method)) {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    res.end("Method Not Allowed");
    return;
  }

  try {
    if (req.query?.kind === "category") {
      await redirectCategory(req.query, res);
      return;
    }
    if (req.query?.kind === "detail") {
      await redirectDetail(req.query, res);
      return;
    }
    finish(res, 404);
  } catch (error) {
    contentStore.unavailable(res);
  }
};
