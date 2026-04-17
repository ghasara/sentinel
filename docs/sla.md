# Service Level Agreement

**Applies to:** Team and Enterprise plans.

## 1. Uptime

| Component                       | Monthly target |
| ------------------------------- | -------------- |
| Dashboard + Edge Functions      | 99.9%          |
| Signal ingest (helper → server) | 99.9%          |
| Stylometric scoring service     | 99.0%          |
| Marketing site                  | 99.5%          |

Scheduled maintenance is announced 72 hours in advance and does not count
against uptime.

## 2. Performance

| Surface                    | Target   |
| -------------------------- | -------- |
| Signal ingest p50          | ≤ 80 ms  |
| Signal ingest p99          | ≤ 400 ms |
| Dashboard session view p99 | ≤ 500 ms |
| Session creation p99       | ≤ 200 ms |

## 3. Incident response

| Severity | Definition                                 | First response | Resolution target |
| -------- | ------------------------------------------ | -------------- | ----------------- |
| P0       | Total outage or data exposure              | 15 min         | 4 h               |
| P1       | Major component down or severe degradation | 30 min         | 8 h               |
| P2       | Partial degradation; workaround exists     | 4 h            | 3 business days   |
| P3       | Cosmetic or low impact                     | 1 business day | 14 business days  |

## 4. Credits

If uptime falls below target in a billing month:

| Uptime  | Credit |
| ------- | ------ |
| < 99.9% | 10%    |
| < 99.0% | 25%    |
| < 95.0% | 50%    |

Credits are applied to the next invoice. Credits are the sole remedy for
unmet availability targets.

## 5. Support channels

| Channel                            | Hours          | Plans            |
| ---------------------------------- | -------------- | ---------------- |
| Email (<support@sentinel.example>) | 24×5           | All              |
| Shared Slack Connect               | Business hours | Team, Enterprise |
| Phone / on-call pager              | 24×7           | Enterprise       |

## 6. Exclusions

The SLA does not cover:

- Failures in Customer-provided infrastructure (SSO, calendar).
- Force majeure events.
- Incidents caused by unauthorized Customer action (deleting their own
  data, misconfiguring RLS through admin overrides, etc.).
- Beta features (clearly labelled "beta" in the dashboard).
