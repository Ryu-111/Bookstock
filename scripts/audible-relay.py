"""Audible catalog search for Bookstock, behind Tailscale Serve."""

import argparse
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import urlopen


class Relay(SimpleHTTPRequestHandler):
    def __init__(self, request, client_address, server):
        super().__init__(request, client_address, server, directory=server.site)

    def log_message(self, *_args):
        # Search terms are in the URL.
        pass

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        origin = self.headers.get("Origin")
        if origin == self.server.origin:
            self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Vary", "Origin")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_HEAD(self):
        if self.serve_static():
            super().do_HEAD()
        else:
            self.send_error(404)

    def serve_static(self):
        return self.server.site and urlsplit(self.path).path.startswith("/Bookstock/")

    def do_GET(self):
        url = urlsplit(self.path)
        if self.serve_static():
            super().do_GET()
            return

        origin = self.headers.get("Origin")
        if origin and origin not in (self.server.origin, self.server.site_origin):
            self.reply(403, {"error": "origin"})
            return

        if url.path != "/audible/search":
            self.reply(404, {"error": "path"})
            return
        params = parse_qs(url.query)
        query = params.get("q", [""])[0].strip()
        field = params.get("field", ["title"])[0]
        if not 1 <= len(query) <= 200 or field not in ("title", "author"):
            self.reply(400, {"error": "query"})
            return

        upstream = "https://api.audible.co.jp/1.0/catalog/products?" + urlencode({
            "author" if field == "author" else "keywords": query,
            "num_results": 12,
            "response_groups": "contributors,media,product_attrs",
        })
        try:
            with urlopen(upstream, timeout=5) as response:
                data = json.load(response)
            products = data["products"]
            if not isinstance(products, list):
                raise ValueError("products")
            books = [payload(p) for p in products[:12] if isinstance(p, dict)]
        except (OSError, URLError, ValueError, KeyError, TypeError):
            self.reply(502, {"error": "audible"})
            return
        self.reply(200, books)


def payload(product):
    authors = product.get("authors")
    images = product.get("product_images")
    return {
        "v": 1,
        "asin": product.get("asin"),
        "title": product.get("title"),
        "authors": [a.get("name") for a in authors if isinstance(a, dict)]
        if isinstance(authors, list) else [],
        "publisher": product.get("publisher_name"),
        "date": product.get("release_date"),
        "minutes": product.get("runtime_length_min"),
        "cover": images.get("500") if isinstance(images, dict) else None,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True)
    parser.add_argument("--site-origin")
    parser.add_argument("--site", help="Parent directory containing the Bookstock build")
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Relay) as server:
        server.origin = args.origin
        server.site = args.site
        server.site_origin = args.site_origin
        server.serve_forever()
