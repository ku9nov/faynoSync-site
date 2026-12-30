---
sidebar_position: 1
title: Introduction to FaynoSync
description: Complete guide to FaynoSync auto-updater service for desktop applications and software distribution
---

# Introduction to FaynoSync

FaynoSync derives its name from the Ukrainian word "файно" (fayno), meaning "excellent," "fine," or "great." This informal term captures the positive and enjoyable experience that FaynoSync aims to provide.

FaynoSync is a comprehensive, powerful auto-updater service written in Golang. Its primary purpose is to keep your applications up-to-date effortlessly across multiple platforms and update mechanisms. With FaynoSync, you can upload your application to various cloud storage providers and set the version number. The client application then communicates with the FaynoSync API to check for updates. If a newer version is available, FaynoSync provides a link to the updated service, and your application will notify the user with an alert.

One of FaynoSync's key strengths is its flexibility and user control. Users can create custom channels, platforms, and architectures with any names they choose, allowing the same workflow to support various application types such as desktop apps, browser extensions, mobile applications, and more. Our goal is to ensure that your creativity is the only limit.

## Key Features

- **[Unified Registry](./api/apps/app-introduction)**: FaynoSync serves as a central registry for different types of applications, providing a streamlined, intuitive API that simplifies managing your updates.

- **Multi-Updater Support**: Support for various update mechanisms including Velopack, Sparkle, Squirrel Windows/macOS, Electron Builder, Tauri, and custom manual updates with artifact isolation for proper file organization.

- **Seamless Updates**: Keep your applications always up-to-date with a straightforward and efficient auto-updating process that adapts to your specific update mechanism.

- **Maximum Flexibility**: Define your channels, platforms, and architectures freely, giving you complete control over how your updates are managed.

- **[Security](./api/tuf/tuf-introduction)**: Keep your cloud storage buckets and applications private — downloads are only accessible through authenticated access with granular permissions. FaynoSync implements a TUF-inspired secure update system for metadata signing, verification, and rollback protection.

- **[Team Management](./team_based_auth)**: Create and manage team users with fine-grained permissions, controlling access to applications and resources across your organization.

- **[Performance Mode](./performance)**: Enable intelligent caching to reduce server load and minimize response times, optimizing your application's performance.

- **[Telemetry System](./telemetry)**: Gain valuable insights with detailed analytics about your application's usage, version distribution, and user base across platforms.

- **[Crash & Failure Reports](./api/reports/reports-introduction)**: Collect crash, failed-update, and failed-install reports from clients, aggregated into deduplicated groups by version, channel, and platform — with open/resolved/muted triage status.

- **[Staged Rollouts](./rollout)**: Ship each version to a controlled percentage of your fleet with deterministic, sticky client-side bucketing, then ramp to 100% — with real adoption tracked on the dashboard against the configured target.

- **[Webhooks](./webhooks)**: Send release, crash report and TUF failure events to Discord, Slack or your own endpoint, signed with HMAC-SHA256, with retries and a delivery log.

- **[Required Intermediate Builds](./intermediate_build)**: Enforce specific update paths for breaking changes and critical updates, ensuring safe and controlled application upgrades.

- **Multi-Cloud Storage**: Seamless integration with AWS S3, Garage (S3-compatible), Digital Ocean Spaces, and GCP Cloud Storage for maximum flexibility and reliability. MinIO remains available for backward compatibility but is deprecated for new setups.

- **Universal Platform Support**: Designed to work with desktop applications, browser extensions, mobile applications, and any other software that requires updates.

## Supported Update Mechanisms

FaynoSync supports multiple update mechanisms to ensure compatibility with various application frameworks:

- **Manual Updates**: Custom update logic for applications with specific requirements
- **Velopack**: Cross-platform desktop updates served through Velopack's native feed protocol — no per-language SDK, with delta updates and CDN-by-default delivery
- **Sparkle**: Native macOS auto-updates — faynoSync hosts a materialized appcast, preserving every element verbatim (signatures, deltas, custom tags) with no SDK
- **Squirrel Windows**: Native support for Windows applications using Squirrel update mechanism
- **Squirrel macOS**: Optimized updates for macOS applications using Squirrel
- **Electron Builder**: Full compatibility with Electron applications using electron-builder. [`@faynosync/electron`](./sdk/electron.mdx) adds update dialogs, download and installation with one call
- **Tauri**: Full compatibility with Tauri applications

See [Updaters Support](./updaters/index.mdx) for details on each mechanism.

## Tutorials

Step-by-step guides from the blog:

- [How to Setup Auto Update for Electron App](https://faynosync.com/blog/electron-auto-update) — auto-updates for Electron apps with electron-builder.
- [Self-Hosted Velopack Update Server: Deltas, Rollbacks, CI](https://faynosync.com/blog/self-hosted-velopack-update-server) — Velopack feeds, delta updates, rollback, and CLI uploads.
- [Self-Hosted Sparkle Update Server: Appcast Hosting for macOS](https://faynosync.com/blog/self-hosted-sparkle-update-server) — Sparkle appcast hosting, EdDSA signatures, critical updates, and CLI uploads.
- [Local Development with faynoSync — Choose Your Path](https://faynosync.com/blog/local-development) — run faynoSync locally with Docker or from source.
- [Private Apps in faynoSync — Keep Your Software Secure](https://faynosync.com/blog/private-apps) — restrict downloads of your builds.
- [Team-Based Authorization in faynoSync — Manage Your Team Like a Pro](https://faynosync.com/blog/team-based-auth) — give team members scoped access.
- [Telemetry Insights — Understand Your Users Better](https://faynosync.com/blog/telemetry-insights) — see which versions your users actually run.
- [Performance Mode — Speed Up Your API](https://faynosync.com/blog/performance-mode) — speed up the API with Redis caching.
- [Fetch Latest Version of App — Smart Update Links](https://faynosync.com/blog/fetch-latest-version) — permanent download links to the latest build.

## Getting Started

This documentation is designed to help you get started with FaynoSync smoothly and enjoyably. Whether you're setting up your first application or configuring complex multi-platform deployments, our comprehensive guides will walk you through every step.

Don't hesitate to request new features or start discussions on our GitHub. We are always looking to improve and make FaynoSync even better for our users. FaynoSync is designed to grow with your needs, from simple single-application deployments to complex enterprise-scale update management systems.