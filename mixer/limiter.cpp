// The last step of the sound mixer: keeps boosted sound from distorting without turning everything down for it.
// Two limiters that look 6 ms ahead: one for the lows by themselves, so that a big bass boost only ever holds back the bass,
// and one for the sum, which hardly has to act after that. A LADSPA plugin, loaded by PipeWire from video-mixer.conf.
#include <algorithm>
#include <cmath>
#include <cstring>
#include <new>
#include <vector>
namespace {
// the parts of LADSPA 1.1 (ladspa.h) that a plugin needs
struct Hint { int kind; float low, high; };
struct Descriptor {
    unsigned long id; const char* label; int properties; const char* name; const char* maker; const char* copyright;
    unsigned long ports; const int* kinds; const char* const* names; const Hint* hints; void* data;
    void* (*instantiate)(const Descriptor*, unsigned long); void (*connect)(void*, unsigned long, float*); void (*activate)(void*);
    void (*run)(void*, unsigned long); void (*run_adding)(void*, unsigned long); void (*set_run_adding_gain)(void*, float);
    void (*deactivate)(void*); void (*cleanup)(void*);
};
constexpr int IN = 1 | 8, OUT = 2 | 8, REALTIME = 4;
constexpr float SPLIT = 150, LOWS = .7f, ALL = .97f;       // hertz; the most the lows and the sum may reach

struct Biquad {      // Butterworth; two in a row make a Linkwitz-Riley filter, whose halves add up to a flat response
    double b0, b1, b2, a1, a2; double x[2]{}, y[2]{};
    Biquad(double freq, double rate, bool high) {
        double w = 2 * M_PI * freq / rate, c = std::cos(w), a = std::sin(w) / std::sqrt(2.), n = 1 + a, k = high ? 1 + c : 1 - c;
        b0 = b2 = k / 2 / n; b1 = (high ? -k : k) / n; a1 = -2 * c / n; a2 = (1 - a) / n;
    }
    float operator()(float in) {
        double v = b0 * in + b1 * x[0] + b2 * x[1] - a1 * y[0] - a2 * y[1] + 1e-20;
        x[1] = x[0]; x[0] = in; y[1] = y[0]; return float(y[0] = v);
    }
    void clear() { x[0] = x[1] = y[0] = y[1] = 0; }
};
struct Limiter {      // both sides get the same gain, so that nothing moves from the middle
    size_t ahead, at = 0, head = 0, count = 0, now = 0; float top, release, held = 1; double sum;
    std::vector<float> left, right, gains; std::vector<std::pair<size_t, float>> least;      // least: a queue of the lowest gains asked for lately
    Limiter(double rate, float top, double seconds) : ahead(std::max<size_t>(1, size_t(rate * .006))), top(top), release(float(1 - std::exp(-1 / (rate * seconds)))),
        sum(double(ahead)), left(ahead), right(ahead), gains(ahead, 1.f), least(ahead + 2) {}
    void step(float& l, float& r) {
        float peak = std::max(std::fabs(l), std::fabs(r)), want = peak > top ? top / peak : 1; size_t n = least.size();
        while (count && least[(head + count - 1) % n].second >= want) --count;
        least[(head + count++) % n] = {now, want};
        while (now - least[head].first > ahead) { head = (head + 1) % n; --count; }
        float low = least[head].second; held = low < held ? low : held + (low - held) * release;      // down at once, back slowly
        sum += held - gains[at]; gains[at] = held; float g = std::min(1.f, float(sum / double(ahead)));       // the average over the time ahead: no clicks
        std::swap(l, left[at]); std::swap(r, right[at]); l *= g; r *= g;
        if (++at == ahead) { at = 0; sum = 0; for (float v : gains) sum += v; }      // no rounding errors that add up
        ++now;
    }
    void clear() { std::fill(left.begin(), left.end(), 0.f); right = left; std::fill(gains.begin(), gains.end(), 1.f); sum = double(ahead); held = 1; at = head = count = now = 0; }
};
struct Plugin {
    float* port[4]{}; Biquad low[4], high[4]; Limiter lows, highs, all;
    explicit Plugin(double rate) : low{{SPLIT, rate, false}, {SPLIT, rate, false}, {SPLIT, rate, false}, {SPLIT, rate, false}},
        high{{SPLIT, rate, true}, {SPLIT, rate, true}, {SPLIT, rate, true}, {SPLIT, rate, true}}, lows(rate, LOWS, .15), highs(rate, 1e9f, .1), all(rate, ALL, .1) {}      // highs only waits, to stay in step with the lows
    void run(unsigned long n) {
        for (unsigned long i = 0; i < n; ++i) {
            float l = port[0][i], r = port[1][i]; if (!std::isfinite(l)) l = 0; if (!std::isfinite(r)) r = 0;
            float bl = low[1](low[0](l)), br = low[3](low[2](r)), hl = high[1](high[0](l)), hr = high[3](high[2](r));
            lows.step(bl, br); highs.step(hl, hr); l = bl + hl; r = br + hr; all.step(l, r);
            port[2][i] = std::clamp(l, -1.f, 1.f); port[3][i] = std::clamp(r, -1.f, 1.f);
        }
    }
    void clear() { for (auto* f : {low, high}) for (int i = 0; i < 4; ++i) f[i].clear(); lows.clear(); highs.clear(); all.clear(); }
};
const int kinds[] = {IN, IN, OUT, OUT}; const char* const names[] = {"In L", "In R", "Out L", "Out R"}; const Hint hints[4] = {};
const Descriptor plugin = {0, "popout_limiter", REALTIME, "Pop-out limiter", "Pop-out", "None", 4, kinds, names, hints, nullptr,
    [](const Descriptor*, unsigned long rate) -> void* { return rate ? new (std::nothrow) Plugin(double(rate)) : nullptr; },
    [](void* p, unsigned long i, float* at) { if (i < 4) static_cast<Plugin*>(p)->port[i] = at; },
    [](void* p) { static_cast<Plugin*>(p)->clear(); }, [](void* p, unsigned long n) { static_cast<Plugin*>(p)->run(n); }, nullptr, nullptr, nullptr,
    [](void* p) { delete static_cast<Plugin*>(p); }};
}
extern "C" __attribute__((visibility("default"))) const Descriptor* ladspa_descriptor(unsigned long i) { return i ? nullptr : &plugin; }
