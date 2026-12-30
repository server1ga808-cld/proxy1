export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    
    // ১. ব্রাউজারের CORS Preflight (OPTIONS) রিকোয়েস্ট হ্যান্ডেল করা (DRM প্লেব্যাকের জন্য এটি আবশ্যিক)
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Max-Age': '86400'
        }
      });
    }

    // ইউআরএল থেকে টার্গেট লিঙ্ক বা লাইসেন্স লিঙ্কটি নেওয়া
    let targetUrl = url.searchParams.get('url');
    if (!targetUrl) {
      return new Response('🛡️ Cloudflare Enterprise IPTV Proxy is Active!\nUsage: https://your-worker.workers.dev/?url=TARGET_URL', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }

    // ইউআরএল ফরম্যাট ভ্যালিডেশন
    try {
      targetUrl = decodeURIComponent(targetUrl);
      new URL(targetUrl);
    } catch (e) {
      return new Response('Invalid Target URL Provided.', { status: 400 });
    }

    // ২. হেডার ক্লোন করা এবং সিকিউরিটি ব্লক বাইপাস করতে ফেক হেডার বসানো
    let headers = new Headers();
    
    // স্ট্যান্ডার্ড অ্যান্ড্রয়েড এক্সোপ্লেয়ার এবং টাটা প্লে গেটওয়ে ফেক হেডার
    headers.set('User-Agent', 'Mozilla/5.0 (Linux; Android 10; TV) AppleWebKit/537.36 ExoPlayerLib/2.15.1');
    headers.set('Origin', new URL(targetUrl).origin);
    headers.set('Referer', targetUrl);
    headers.set('Accept', '*/*');

    // ব্রাউজারের পাঠানো প্রয়োজনীয় হেডার পাস করা (যেমন কন্টেন্ট-টাইপ)
    if (request.headers.has('Content-Type')) {
      headers.set('Content-Type', request.headers.get('Content-Type'));
    }

    // ৩. বডি রিড করা (Widevine DRM Challenge-এর জন্য বাইনারি ডাটা রিড করা হয়)
    let bodyData = null;
    if (request.method === 'POST') {
      const contentType = request.headers.get('Content-Type') || '';
      if (contentType.includes('application/octet-stream') || contentType.includes('text/xml')) {
        bodyData = await request.arrayBuffer(); // বাইনারি লাইসেন্স চ্যালেঞ্জ ডাটা
      } else {
        bodyData = await request.text();
      }
    }

    try {
      // ৪. মূল সার্ভার থেকে ভিডিও ডেটা বা লাইসেন্স রিড করা
      let response = await fetch(targetUrl, {
        method: request.method,
        headers: headers,
        body: bodyData,
        redirect: 'follow' // রি-ডাইরেকশন (302) অটো ফলো হবে
      });

      // ৫. ব্রাউজারের CORS বাইপাস করতে রেসপন্স হেডার রিরাইট করা
      let newHeaders = new Headers(response.headers);
      newHeaders.set('Access-Control-Allow-Origin', '*');
      newHeaders.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      newHeaders.set('Access-Control-Allow-Headers', '*');
      newHeaders.set('Access-Control-Expose-Headers', '*');
      newHeaders.set('Cache-Control', 'no-cache, no-store, must-revalidate');

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders
      });

    } catch (error) {
      return new Response(`Proxy Error: Failed to fetch target. Details: ${error.message}`, {
        status: 502,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Content-Type': 'text/plain'
        }
      });
    }
  }
};
