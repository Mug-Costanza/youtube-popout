// Plays background sounds for the YouTube pop-out: any number of recordings at once, each one looping without a gap.
// Standard input, one line for everything that should be heard:  volume <tab> how <tab> file  [<tab> volume <tab> how <tab> file ...]
//   how: "asis", or "level" to bring a file of unknown loudness to the level of the others.  file: a path, or white, pink or brown (noise made here).
// Sounds missing from the newest line fade out while the new ones fade in; an empty line, or the pop-out going away, fades everything out and ends this.
// Files are read a little at a time. Formats: whatever libsndfile knows (ogg, opus, mp3, flac, wav).
// Build: g++ -O2 -o ambience-player ambience-player.cpp -lpulse-simple -lpulse -l:libsndfile.so.1        Run: ambience-player [output device]
#include <pulse/simple.h>
#include <poll.h>
#include <unistd.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <memory>
#include <string>
#include <vector>
extern "C" {                                                               // from sndfile.h, which is not installed here
struct SF_INFO { int64_t frames; int samplerate, channels, format, sections, seekable; };
void* sf_open(const char*, int, SF_INFO*); int sf_close(void*); int64_t sf_seek(void*, int64_t, int), sf_readf_float(void*, float*, int64_t);
}
constexpr int RATE = 48000, N = 2400; constexpr float FADE = 1.5f, HALF = float(M_PI) / 2;       // N: 50 ms at a time

struct File {                                                              // one pass through a file, as 48 kHz stereo
    void* f = nullptr; SF_INFO i{}; std::vector<float> buf; int64_t have = 0, at = 0, played = 0, total = 0; double pos = 4; float h[4][2]{};
    explicit File(const std::string& path) {
        f = sf_open(path.c_str(), 0x10, &i); if (!f) return;
        if (i.frames < 4800 || i.frames > int64_t(1) << 40 || i.channels < 1 || i.channels > 8 || i.samplerate < 4000) { sf_close(f); f = nullptr; return; }
        total = int64_t(double(i.frames) * RATE / i.samplerate); buf.resize(size_t(2048) * i.channels);
    }
    File(const File&) = delete;
    ~File() { if (f) sf_close(f); }
    void source(float* o) {
        if (at >= have) { have = std::max<int64_t>(0, sf_readf_float(f, buf.data(), 2048)); at = 0; }
        if (!have) { o[0] = o[1] = 0; return; }
        const float* p = &buf[size_t(at++) * i.channels]; o[0] = p[0]; o[1] = p[i.channels > 1 ? 1 : 0];
    }
    void next(float* o) {
        ++played;
        if (i.samplerate == RATE) { source(o); return; }
        for (; pos >= 1; pos -= 1) { std::copy(&h[1][0], &h[4][0], &h[0][0]); source(h[3]); }
        float t = float(pos);
        for (int c = 0; c < 2; ++c) { float a = h[0][c], b = h[1][c], d = h[2][c], e = h[3][c]; o[c] = b + .5f * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); }
        pos += double(i.samplerate) / RATE;
    }
};
static float leveled(const std::string& path) {                            // a gain that brings the file near the others: listens to 12 short spots
    File f(path); if (!f.f) return 1;
    double sum = 0; float peak = .05f; int64_t n = 0;
    for (int s = 0; s < 12; ++s) {
        if (f.i.seekable) sf_seek(f.f, f.i.frames * s / 12, 0);
        int64_t k = sf_readf_float(f.f, f.buf.data(), 2048); for (int c = 0; c < 4 && k > 0; ++c) { for (int64_t j = 0; j < k * f.i.channels; ++j) { sum += f.buf[j] * f.buf[j]; peak = std::max(peak, std::fabs(f.buf[j])); } n += k * f.i.channels; k = sf_readf_float(f.f, f.buf.data(), 2048); }
    }
    return n && sum > 0 ? std::clamp(float(.13 / std::sqrt(sum / double(n))), .1f, std::min(12.f, 2 / peak)) : 1;
}
struct Voice {
    std::string path; float gain = 1, now = 0, want = 0, fade = 0; bool on = true; int noise = 0; std::unique_ptr<File> a, b; int64_t cross = 0; float p[2][7]{}; uint32_t seed = 2463534242u;
    Voice(const std::string& name, bool level) : path(name) {
        noise = name == "white" ? 1 : name == "pink" ? 2 : name == "brown" ? 3 : 0; if (noise) return;
        a = std::make_unique<File>(path); if (a->f) { cross = std::min<int64_t>(4 * RATE, a->total / 3); if (level) gain = leveled(path); }
    }
    bool ok() const { return noise || (a && a->f); }
    float hiss(int c) {
        seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; float w = float(int32_t(seed)) / 2147483648.f, *q = p[c];
        if (noise == 1) return w * .094f;
        if (noise == 3) return (q[0] = .996f * q[0] + w * .0277f);
        q[0] = .99886f * q[0] + w * .0555179f; q[1] = .99332f * q[1] + w * .0750759f; q[2] = .969f * q[2] + w * .153852f; q[3] = .8665f * q[3] + w * .3104856f; q[4] = .55f * q[4] + w * .5329522f; q[5] = -.7616f * q[5] - w * .016898f;
        float r = q[0] + q[1] + q[2] + q[3] + q[4] + q[5] + q[6] + w * .5362f; q[6] = w * .115926f; return r * .05f;       // Paul Kellet's pink filter
    }
    bool next(float* o) {                                                  // the end of the file melts into its start
        if (noise) { o[0] = hiss(0); o[1] = hiss(1); return true; }
        int64_t left = a->total - a->played; a->next(o);
        if (left <= cross) {
            if (!b) { b = std::make_unique<File>(path); if (!b->f) return false; }        // deleted meanwhile
            float t = 1 - float(left) / float(cross), v[2]; b->next(v); float x = std::cos(HALF * t), y = std::sin(HALF * t);
            o[0] = o[0] * x + v[0] * y; o[1] = o[1] * x + v[1] * y; if (left <= 1) a = std::move(b);
        }
        return true;
    }
};
static float soft(float x) { float a = std::fabs(x); return a < .8f ? x : std::copysign(.8f + .19f * std::tanh((a - .8f) / .19f), x); }
int main(int argc, char** argv) {
    std::vector<std::unique_ptr<Voice>> all; std::string text; bool more = true; pa_simple* out = nullptr; int16_t block[N * 2];
    auto obey = [&](const std::string& line) {
        std::vector<std::string> w; for (size_t s = 0, e; s <= line.size(); s = e + 1) { e = std::min(line.find('\t', s), line.size()); w.push_back(line.substr(s, e - s)); }
        for (auto& v : all) v->on = false;
        for (size_t k = 0; k + 2 < w.size(); k += 3) {
            float x = std::strtof(w[k].c_str(), nullptr); if (!(x > 0)) continue;
            auto v = std::find_if(all.begin(), all.end(), [&](auto& o) { return o->path == w[k + 2] && !o->on; });
            if (v == all.end()) { if (all.size() >= 8) continue; auto n = std::make_unique<Voice>(w[k + 2], w[k + 1] == "level"); if (!n->ok()) continue; n->now = std::min(x, 4.f); all.push_back(std::move(n)); v = all.end() - 1; }
            (*v)->on = true; (*v)->want = std::min(x, 4.f);
        }
    };
    for (;;) {
        for (pollfd p{0, POLLIN, 0}; more && poll(&p, 1, all.empty() && !out ? -1 : 0) > 0;) {
            char c[4096]; ssize_t n = read(0, c, sizeof c); if (n <= 0) { more = false; obey(""); break; }
            text.append(c, size_t(n)); size_t e = text.rfind('\n'); if (e == std::string::npos) continue;
            size_t s = e ? text.rfind('\n', e - 1) : std::string::npos; s = s == std::string::npos ? 0 : s + 1; obey(text.substr(s, e - s)); text.erase(0, e + 1); break;     // only the newest line counts
        }
        if (all.empty()) break;
        if (!out) {
            pa_sample_spec spec{PA_SAMPLE_S16LE, RATE, 2}; pa_buffer_attr buf{uint32_t(-1), RATE * 4 / 5, uint32_t(-1), uint32_t(-1), uint32_t(-1)};       // 200 ms
            out = pa_simple_new(nullptr, "Background sounds", PA_STREAM_PLAYBACK, argc > 1 ? argv[1] : nullptr, "Ambience", &spec, nullptr, &buf, nullptr); if (!out) return 1;
        }
        for (int i = 0; i < N; ++i) {
            float x = 0, y = 0;
            for (auto& v : all) {
                float o[2]; if (v->on || v->fade > 0) { if (!v->next(o)) { v->on = false; v->fade = 0; continue; } } else continue;
                v->now += (v->want - v->now) * (1 / (RATE * .15f)); v->fade = std::clamp(v->fade + (v->on ? 1 : -1) / (RATE * FADE), 0.f, 1.f);
                float g = v->now * v->gain * std::sin(HALF * v->fade); x += o[0] * g; y += o[1] * g;
            }
            block[i * 2] = int16_t(soft(x) * 32767); block[i * 2 + 1] = int16_t(soft(y) * 32767);
        }
        all.erase(std::remove_if(all.begin(), all.end(), [](auto& v) { return !v->on && v->fade <= 0; }), all.end());
        if (pa_simple_write(out, block, sizeof block, nullptr) < 0) return 1;
    }
    if (out) { pa_simple_drain(out, nullptr); pa_simple_free(out); }
}
