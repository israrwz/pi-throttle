# pi-throttle

A small Pi extension that delays outbound LLM provider calls. Use it to reduce request bursts and help avoid provider rate limits.

## Install

```bash
pi install git:github.com/israrwz/pi-throttle
```

## Usage

Delay each provider call by five seconds:

```text
/throttle 5
```

Decimals are supported, such as `/throttle 1.5`. Disable throttling with:

```text
/throttle 0
```

The setting applies to the current Pi runtime. It adds a fixed delay; it does not track provider quotas or `Retry-After` headers.
