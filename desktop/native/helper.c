// The app's small Windows helper. One program, two jobs:
//
//   popout-helper.exe <origin> ...          started by the browser for the extension (native messaging). It passes messages between
//                                           the browser (its standard input and output) and the app (a named pipe), and nothing else.
//   popout-helper.exe window <handle>       started by the app. Keeps the browser's picture-in-picture window right behind the
//                                           app's window <handle>, and presses the one key the extension asks for. Lines in, lines out.
//
// It uses only Windows itself, no C library, so it can be built with clang and ld on Linux; see scripts/helper.mjs.
// The declarations below replace windows.h, with the same names and values.
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32; typedef unsigned long long u64; typedef long long i64; typedef void *HANDLE;
typedef struct { int left, top, right, bottom; } RECT;
typedef struct { u64 internal, high, offset; HANDLE event; } OVERLAPPED;
typedef struct { HANDLE hwnd; u32 message; u64 w; i64 l; u32 time; int x, y; u32 private; } MSG;
typedef struct { u32 type, pad; u16 vk, scan; u32 flags, time, pad2; u64 extra, rest; } INPUT; // for a key; 40 bytes
#define API __declspec(dllimport)
API u16 *GetCommandLineW(void); API void ExitProcess(u32); API HANDLE GetStdHandle(u32); API int CloseHandle(HANDLE); API u32 GetLastError(void); API void Sleep(u32);
API int ReadFile(HANDLE, void *, u32, u32 *, OVERLAPPED *); API int WriteFile(HANDLE, const void *, u32, u32 *, OVERLAPPED *);
API HANDLE CreateFileW(const u16 *, u32, u32, void *, u32, u32, HANDLE); API int GetOverlappedResult(HANDLE, OVERLAPPED *, u32 *, int); API int CancelIoEx(HANDLE, OVERLAPPED *);
API HANDLE CreateEventW(void *, int, int, const u16 *); API HANDLE CreateThread(void *, u64, u32 (*)(void *), void *, u32, u32 *);
API u32 GetEnvironmentVariableW(const u16 *, u16 *, u32); API HANDLE GetProcessHeap(void); API void *HeapAlloc(HANDLE, u32, u64);
API void AcquireSRWLockExclusive(void *); API void ReleaseSRWLockExclusive(void *); API u32 GetCurrentThreadId(void);
API HANDLE OpenProcess(u32, int, u32); API int QueryFullProcessImageNameW(HANDLE, u32, u16 *, u32 *); API int WideCharToMultiByte(u32, u32, const u16 *, int, u8 *, int, void *, void *);
API int EnumWindows(int (*)(HANDLE, i64), i64); API int GetClassNameW(HANDLE, u16 *, int); API int GetWindowTextW(HANDLE, u16 *, int); API int IsWindowVisible(HANDLE); API int IsWindow(HANDLE);
API int IsIconic(HANDLE); API i64 GetWindowLongPtrW(HANDLE, int); API u32 GetWindowThreadProcessId(HANDLE, u32 *); API int GetWindowRect(HANDLE, RECT *); API u32 GetDpiForWindow(HANDLE);
API int SetWindowPos(HANDLE, HANDLE, int, int, int, int, u32); API HANDLE GetWindow(HANDLE, u32); API int SetProcessDpiAwarenessContext(HANDLE);
API HANDLE SetWinEventHook(u32, u32, HANDLE, void (*)(HANDLE, u32, HANDLE, int, int, u32, u32), u32, u32, u32); API u64 SetTimer(HANDLE, u64, u32, void *);
API int GetMessageW(MSG *, HANDLE, u32, u32); API i64 DispatchMessageW(const MSG *); API int PostThreadMessageW(u32, u32, u64, i64); API u32 SendInput(u32, INPUT *, int);
API int PostMessageW(HANDLE, u32, u64, i64); API HANDLE GetForegroundWindow(void); API int SetForegroundWindow(HANDLE);
#define NONE ((HANDLE)-1)

// clang may call these by itself
void *memcpy(void *to, const void *from, u64 n) { u8 *a = to; const u8 *b = from; while (n--) *a++ = *b++; return to; }
void *memset(void *to, int v, u64 n) { u8 *a = to; while (n--) *a++ = (u8)v; return to; }

static HANDLE in, out;
static int whole(HANDLE h, void *to, u32 n) { // reads exactly n bytes
  for (u32 got; n; n -= got, to = (u8 *)to + got) if (!ReadFile(h, to, n, &got, 0) || !got) return 0;
  return 1;
}
static int put(HANDLE h, const void *from, u32 n) {
  for (u32 did; n; n -= did, from = (const u8 *)from + did) if (!WriteFile(h, from, n, &did, 0) || !did) return 0;
  return 1;
}

// --- between the browser and the app. Every message, in both directions and on both sides: 4 bytes length, then JSON
#define MOST (1 << 16) // as agreed in the extension's PROTOCOL.md
static HANDLE pipe = NONE; // the app, or NONE while it isn't open
static void *lock; // of `pipe` and of writing to it
static HANDLE wrote, came; // events, one per direction: a pipe that is read and written at once needs overlapped calls
static int pipe_io(HANDLE p, int writing, void *data, u32 n, HANDLE event) {
  while (n) {
    OVERLAPPED o = {0, 0, 0, event};
    u32 did = 0;
    int ok = writing ? WriteFile(p, data, n, 0, &o) : ReadFile(p, data, n, 0, &o);
    if (!ok && GetLastError() != 997) return 0; // 997: it goes on in the background
    if (!GetOverlappedResult(p, &o, &did, 1) || !did) return 0;
    n -= did; data = (u8 *)data + did;
  }
  return 1;
}
static void to_browser(const void *text, u32 n) { if (!put(out, &n, 4) || !put(out, text, n)) ExitProcess(0); }

// The app may open later than the browser, or again: what the extension said first, and last about the video, is kept for it
static u8 hello[1028], state[MOST + 4];
static int is_a(const u8 *text, u32 n, const char *kind) { // the "type" of a message; the extension writes it first, without spaces
  const char *start = "{\"type\":\"";
  u32 i = 0;
  for (; *start; start++, i++) if (i >= n || text[i] != (u8)*start) return 0;
  for (; *kind; kind++, i++) if (i >= n || text[i] != (u8)*kind) return 0;
  return i < n && text[i] == '"';
}
static u32 size(const u8 *message) { u32 n; memcpy(&n, message, 4); return n; }
static u32 from_browser(void *unused) {
  (void)unused;
  u8 *text = HeapAlloc(GetProcessHeap(), 0, MOST + 4);
  for (;;) {
    u32 n;
    if (!whole(in, &n, 4) || n > MOST || !whole(in, text + 4, n)) ExitProcess(0); // the browser closed the connection
    memcpy(text, &n, 4);
    AcquireSRWLockExclusive(&lock);
    if (n <= 1024 && is_a(text + 4, n, "hello")) memcpy(hello, text, n + 4);
    if (is_a(text + 4, n, "state") || is_a(text + 4, n, "none")) memcpy(state, text, n + 4);
    if (pipe != NONE && !pipe_io(pipe, 1, text, n + 4, wrote)) CancelIoEx(pipe, 0); // the reader notices and closes it
    ReleaseSRWLockExclusive(&lock);
  }
}

/** The app writes the name of its pipe and a secret into the file `link` in its data folder, which only this user can read: two lines. */
static HANDLE knock(const u8 *origin, u32 originlength) {
  static u16 file[600], name[200]; static u8 text[300], first[1200];
  u32 n = GetEnvironmentVariableW(L"APPDATA", file, 500), got = 0, i = 0, k = 4;
  if (!n || n >= 500) return NONE;
  for (const u16 *s = L"\\YouTube Pop-out\\link"; (file[n++] = *s); s++);
  HANDLE f = CreateFileW(file, 0x80000000, 7, 0, 3, 0, 0);
  if (f == NONE) return NONE;
  int ok = ReadFile(f, text, sizeof text - 1, &got, 0);
  CloseHandle(f);
  if (!ok || !got) return NONE;
  while (i < got && i < 199 && text[i] > 31) { name[i] = text[i]; i++; }
  name[i] = 0;
  const u16 *start = L"\\\\.\\pipe\\";
  for (int j = 0; start[j]; j++) if (name[j] != start[j]) return NONE; // a pipe on this computer and nothing else
  if (i >= got || text[i] != '\n') return NONE;
  HANDLE p = CreateFileW(name, 0xC0000000, 0, 0, 3, 0x40000000 | 0x100000, 0); // overlapped; the other end may not act as this user
  if (p == NONE) return NONE;
  for (i++; i < got && text[i] > 31; i++) first[k++] = text[i];
  first[k++] = '\n';
  for (u32 j = 0; j < originlength; j++) first[k++] = origin[j];
  u32 length = k - 4;
  memcpy(first, &length, 4);
  if (!pipe_io(p, 1, first, k, wrote) || (size(hello) && !pipe_io(p, 1, hello, size(hello) + 4, wrote)) || (size(state) && !pipe_io(p, 1, state, size(state) + 4, wrote))) { CloseHandle(p); return NONE; }
  return p;
}
static void bridge(const u8 *origin, u32 originlength) {
  u8 *text = HeapAlloc(GetProcessHeap(), 0, MOST);
  wrote = CreateEventW(0, 1, 0, 0); came = CreateEventW(0, 1, 0, 0);
  CreateThread(0, 0, from_browser, 0, 0, 0);
  for (;; Sleep(1000)) {
    AcquireSRWLockExclusive(&lock);
    HANDLE p = pipe = knock(origin, originlength);
    ReleaseSRWLockExclusive(&lock);
    if (p == NONE) continue;
    for (u32 n; pipe_io(p, 0, &n, 4, came) && n <= MOST && pipe_io(p, 0, text, n, came);) to_browser(text, n);
    AcquireSRWLockExclusive(&lock);
    pipe = NONE;
    CloseHandle(p);
    ReleaseSRWLockExclusive(&lock);
    to_browser("{\"type\":\"mix\"}", 14); // the app is gone, and with it what it did to the sound
  }
}

// --- the browser's picture, right behind the app's window, which has a see-through gap for it
static HANDLE mine, picture;
static int guessed; // the picture was not found by its title
static RECT before; // where the picture was when it was found
static int ontop; // the app's window is to stay above others. Some programs in full-screen mode take that away, so it is looked after
static int inside, gap[4]; // gap: x, y, width, height within the app's window, at 96 dots per inch
static volatile int asked[4];
static RECT shown; // where it was put last
static u32 mainthread;
#define ORDER 0x401 /* messages to the main thread */
#define QUIT 0x402

static void say(const char *word, HANDLE h, int a, int b) {
  char s[120]; u32 k = 0;
  while (*word) s[k++] = *word++;
  i64 v[3] = {(i64)h, a, b};
  for (int i = 0; i < 3; i++) {
    char d[24]; int n = 0; u64 x = v[i] < 0 ? -(u64)v[i] : (u64)v[i];
    s[k++] = ' ';
    if (v[i] < 0) s[k++] = '-';
    do d[n++] = (char)('0' + x % 10); while (x /= 10);
    while (n) s[k++] = d[--n];
  }
  s[k++] = '\n';
  if (!put(out, s, k)) ExitProcess(0);
}
static u16 plain(u16 c) { return c >= 'A' && c <= 'Z' ? c + 32 : c == '-' ? ' ' : c; }
static int same(const u16 *a, const u16 *b) { while (*a && plain(*a) == plain(*b)) a++, b++; return plain(*a) == plain(*b); }
static int browser(HANDLE w) {
  static const u16 names[][14] = // no pointers in here: the program has no relocation table
    {L"chrome.exe", L"brave.exe", L"msedge.exe", L"firefox.exe", L"chromium.exe", L"vivaldi.exe", L"opera.exe"};
  static u16 path[1024];
  u32 id = 0, n = 1024;
  GetWindowThreadProcessId(w, &id);
  HANDLE p = OpenProcess(0x1000, 0, id);
  if (!p) return 0;
  int ok = QueryFullProcessImageNameW(p, 0, path, &n);
  CloseHandle(p);
  if (!ok) return 0;
  const u16 *name = path;
  for (const u16 *s = path; *s; s++) if (*s == '\\') name = s + 1;
  for (u32 i = 0; i < sizeof names / sizeof *names; i++) if (same(name, names[i])) return 1;
  return 0;
}
#define TOPMOST 8
static HANDLE sure, maybe;
static int kind(HANDLE w) { // 1: a window of a Chromium browser, 2: of Firefox, 0: something else
  u16 name[64] = {0};
  GetClassNameW(w, name, 64);
  return same(name, L"Chrome_WidgetWin_1") ? 1 : same(name, L"MozillaDialogClass") || same(name, L"MozillaWindowClass") ? 2 : 0;
}
static int pictures(HANDLE w, i64 unused) {
  (void)unused;
  u16 title[64] = {0};
  if (w == mine || !IsWindowVisible(w) || IsIconic(w) || !GetWindowTextW(w, title, 64)) return 1;
  int k = kind(w);
  if (!k || !(GetWindowLongPtrW(w, -20) & TOPMOST) || !browser(w)) return 1;
  if (same(title, L"Picture in picture")) { sure = w; return 0; } // "Picture-in-Picture" in Firefox: - and capitals don't matter
  if (k == 1 && !maybe) maybe = w; // a browser in another language: its only window that stays on top
  return 1;
}
static HANDLE below(HANDLE w) { // the next one in the order that can be seen
  while ((w = GetWindow(w, 2)) && !IsWindowVisible(w));
  return w;
}
static void rise(void) { // or no longer, if that was just switched off
  int is = (GetWindowLongPtrW(mine, -20) & TOPMOST) != 0;
  if (is != ontop) SetWindowPos(mine, (HANDLE)(i64)(ontop ? -1 : -2), 0, 0, 0, 0, 0x4000 | 0x0010 | 0x0200 | 1 | 2);
}
static void place(int again) {
  RECT r;
  if (!picture || !inside || gap[2] < 1 || !IsWindowVisible(mine) || IsIconic(mine) || !GetWindowRect(mine, &r)) return;
  int dpi = (int)GetDpiForWindow(mine);
  if (dpi < 96) dpi = 96;
  int x = r.left + gap[0] * dpi / 96, y = r.top + gap[1] * dpi / 96, w = (gap[2] * dpi + 95) / 96, h = (gap[3] * dpi + 95) / 96;
  RECT want = {x - 1, y - 1, x + w + 1, y + h + 1}; // a pixel more on every side, under the app's own rim, so no slit is left
  if (!again && below(mine) == picture && want.left == shown.left && want.top == shown.top && want.right == shown.right && want.bottom == shown.bottom) return;
  shown = want;
  // right below `mine`; without waiting for the browser and without giving it the keyboard
  SetWindowPos(picture, mine, want.left, want.top, want.right - want.left, want.bottom - want.top, 0x4000 | 0x0010 | 0x0200);
}
static void let_go(void) { // back where the browser had it, above other windows
  if (picture && shown.right != shown.left && IsWindow(picture)) SetWindowPos(picture, NONE, before.left, before.top, before.right - before.left, before.bottom - before.top, 0x4000 | 0x0010 | 0x0200);
  memset(&shown, 0, sizeof shown);
}
static void look(void) {
  if (!IsWindow(mine)) { let_go(); ExitProcess(0); }
  if (picture && (!IsWindow(picture) || !IsWindowVisible(picture))) { picture = 0; memset(&shown, 0, sizeof shown); say("gone", 0, 0, 0); }
  if (!picture || guessed) {
    sure = maybe = 0;
    EnumWindows(pictures, 0);
    HANDLE w = sure ? sure : picture ? picture : maybe;
    if (w && w != picture) {
      let_go();
      if (GetWindowRect(w, &before)) { picture = w; guessed = !sure; say(sure ? "found" : "maybe", w, before.right - before.left, before.bottom - before.top); }
    }
  }
  if (picture && inside && shown.right != shown.left) { // was it moved, or doesn't it take this size?
    RECT is;
    if (GetWindowRect(picture, &is) && (is.left != shown.left || is.top != shown.top || is.right != shown.right || is.bottom != shown.bottom)) place(1);
  }
  rise();
  place(0);
}
static void changed(HANDLE hook, u32 event, HANDLE w, int object, int child, u32 thread, u32 time) {
  (void)hook; (void)thread; (void)time; (void)event;
  if (object || child) return; // only windows themselves
  if (w == mine) place(0); else if (w == picture) look();
}

// --- the key. Browsers start sound and picture-in-picture only after a real key press in the page; the extension says when, and swallows it
static u16 title[320];
static int titled(HANDLE w, i64 unused) {
  (void)unused;
  static u16 is[600];
  if (w == mine || w == picture || !IsWindowVisible(w) || !kind(w) || !GetWindowTextW(w, is, 600) || !browser(w)) return 1;
  for (const u16 *s = is; *s; s++) {
    u32 k = 0;
    while (title[k] && s[k] == title[k]) k++;
    if (!title[k]) { sure = w; return 0; }
  }
  return 1;
}
static void type(u16 key, u16 scan) {
  INPUT two[2] = {{1, 0, key, scan, 0, 0, 0, 0, 0}, {1, 0, key, scan, 2, 0, 0, 0, 0}};
  SendInput(2, two, sizeof(INPUT));
}
/** First as a message to that window, which stays where it is. If the page didn't get that, `real`: the window comes forward, gets the key, and the one before it returns. */
static void press(int real) {
  sure = 0;
  if (title[0]) EnumWindows(titled, 0);
  HANDLE w = sure;
  if (!w) { say("key", 0, real, 0); return; }
  if (IsIconic(w)) { say("key", w, real, 0); return; } // it would have to be restored; the user does that
  HANDLE was = GetForegroundWindow();
  if (!real) { // a browser passes keys on to its page only while it believes that its window is the active one, so it is told that, and then the truth again
    if (was != w) PostMessageW(w, 0x0006, 1, 0);
    PostMessageW(w, 0x100, 'Q', 0x00100001);
    PostMessageW(w, 0x101, 'Q', (i64)0xC0100001);
    if (was != w) { Sleep(100); if (GetForegroundWindow() != w) PostMessageW(w, 0x0006, 0, 0); }
    say("key", w, 0, 1);
    return;
  }
  if (was != w) {
    type(0xE8, 0); // a key that means nothing: Windows lets only the program that had the last input bring a window forward
    SetForegroundWindow(w);
    for (int i = 0; i < 20 && GetForegroundWindow() != w; i++) Sleep(10);
    Sleep(60);
  }
  int there = GetForegroundWindow() == w; // never type into any other window
  if (there) type('Q', 0x10);
  if (was != w && was) { Sleep(120); SetForegroundWindow(was); }
  say("key", w, 1, there);
}
static u32 number(const char **at) { u32 x = 0; while (**at == ' ') (*at)++; while (**at >= '0' && **at <= '9' && x < 100000) x = x * 10 + (u32)(*(*at)++ - '0'); return x; }
static u32 orders(void *unused) { // lines: in X Y WIDTH HEIGHT | out | top 0 or 1 | sleep 0 or 1 | key 0 or 1, the title as groups of four hexadecimal digits
  (void)unused;
  static char line[1400]; u32 k = 0;
  static u16 given[320];
  for (char c; whole(in, &c, 1);) {
    if (c != '\n') { if (k < sizeof line - 1) line[k++] = c; continue; }
    line[k] = 0; k = 0;
    const char *at = line;
    while (*at > ' ') at++;
    if (line[0] == 'i') { for (int i = 0; i < 4; i++) asked[i] = (int)number(&at); PostThreadMessageW(mainthread, ORDER, 1, 0); }
    if (line[0] == 'o') PostThreadMessageW(mainthread, ORDER, 2, 0);
    if (line[0] == 't') PostThreadMessageW(mainthread, ORDER, 4, number(&at) != 0);
    if (line[0] == 's') PostThreadMessageW(mainthread, ORDER, 5, number(&at) != 0);
    if (line[0] == 'k') {
      u32 real = number(&at), n = 0;
      while (*at == ' ') at++;
      for (; n < 319 && at[0] && at[1] && at[2] && at[3]; at += 4) { u16 x = 0; for (int i = 0; i < 4; i++) x = (u16)(x << 4 | (at[i] <= '9' ? at[i] - '0' : (at[i] | 32) - 'a' + 10)); given[n++] = x; }
      given[n] = 0;
      AcquireSRWLockExclusive(&lock); memcpy(title, given, sizeof title); ReleaseSRWLockExclusive(&lock);
      PostThreadMessageW(mainthread, ORDER, 3, real != 0);
    }
  }
  PostThreadMessageW(mainthread, QUIT, 0, 0); // the app is gone
  return 0;
}
static void follow(HANDLE window) {
  mine = window;
  mainthread = GetCurrentThreadId();
  SetProcessDpiAwarenessContext((HANDLE)-4); // real pixels, on every screen
  if (!IsWindow(mine)) ExitProcess(2);
  u32 app = 0;
  GetWindowThreadProcessId(mine, &app);
  u64 timer = SetTimer(0, 0, 200, 0); // also makes the queue the other thread writes to
  SetWinEventHook(0x800B, 0x800B, 0, changed, app, 0, 0); // the app's window moves
  SetWinEventHook(0x8001, 0x8003, 0, changed, 0, 0, 2); // windows close, appear, disappear
  say("ready", mine, (int)GetDpiForWindow(mine), (int)GetWindowLongPtrW(mine, -20));
  CreateThread(0, 0, orders, 0, 0, 0);
  for (MSG m; GetMessageW(&m, 0, 0, 0) > 0;) {
    if (m.message == QUIT) break;
    if (m.message == ORDER && m.w == 1) { inside = 1; for (int i = 0; i < 4; i++) gap[i] = asked[i]; }
    if (m.message == ORDER && m.w == 2) { let_go(); inside = 0; }
    if (m.message == ORDER && m.w == 3) { AcquireSRWLockExclusive(&lock); press((int)m.l); ReleaseSRWLockExclusive(&lock); }
    if (m.message == ORDER && m.w == 4) ontop = m.l != 0;
    if (m.message == ORDER && m.w == 5) timer = SetTimer(0, timer, m.l ? 5000 : 200, 0); // the app's window is hidden, or shown again
    if (m.message == ORDER || m.message == 0x113) look(); else DispatchMessageW(&m);
  }
  let_go();
  ExitProcess(0);
}

/** The next word of the command line; quotes around it are taken off. */
static const u16 *word(const u16 **at, u32 *n) {
  const u16 *s = *at;
  while (*s == ' ' || *s == '\t') s++;
  u16 end = *s == '"' ? *s++ : ' ';
  const u16 *first = s;
  while (*s && *s != end) s++;
  *n = (u32)(s - first);
  *at = *s ? s + 1 : s;
  return first;
}
void start(void) {
  in = GetStdHandle((u32)-10); out = GetStdHandle((u32)-11);
  const u16 *line = GetCommandLineW(), *a, *b;
  u32 n, m;
  word(&line, &n); // the program itself
  a = word(&line, &n);
  b = word(&line, &m);
  if (n == 6 && a[0] == 'w' && a[1] == 'i' && a[5] == 'w') {
    u64 h = 0;
    for (u32 i = 0; i < m && b[i] >= '0' && b[i] <= '9'; i++) h = h * 10 + b[i] - '0';
    follow((HANDLE)h);
  }
  if (!n) ExitProcess(1);
  if (m && !(a[0] == 'c' && a[1] == 'h')) { a = b; n = m; } // Firefox gives the path of its manifest first, then the extension's ID
  static u8 origin[600];
  int k = WideCharToMultiByte(65001, 0, a, (int)n, origin, sizeof origin, 0, 0);
  if (k < 1) ExitProcess(1);
  bridge(origin, (u32)k);
}
