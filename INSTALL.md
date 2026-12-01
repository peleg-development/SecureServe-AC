# SecureServe 1.6.0 Stable Quickstart

---

## 1) Install

1. **Create a folder** in your server files named **`[anticheat]`**.
2. **Place both resources** inside it:

   * `SecureServe`
   * `keep-alive`
3. In your `server.cfg`, ensure the folder (or each resource) is started:

   ```cfg
   # Option A – ensure the whole category
   ensure [anticheat]

   # Option B – ensure resources individually
   # ensure SecureServe
   # ensure keep-alive
   ```

> **Important:** Keep `keep-alive` enabled together with `SecureServe`.

---

## 2) Configure (open `config.lua`)

Read the config file from top to bottom and adjust values to your server.

### Admin Panel

* **Command:** `/ssm`
* **Who can open it:** Defined by your admin settings below (licenses & webhook).

```lua
-- !!! IMPORTANT !!! ADMIN PANEL COMMAND: /ssm
SecureServe.AdminMenu = {
    Webhook = "",           -- Discord webhook URL for admin actions/logs
    Licenses = {             -- Add Rockstar licenses of your admins here
        -- "license:xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
    },
    AutoRefresh = {          -- UI refresh intervals (milliseconds)
        players = 5000,
        bans    = 15000,
        stats   = 10000
    }
}
```

> **Tip:** Paste a valid Discord webhook into `Webhook` and add trusted admin licenses.

### Server Security

There is a `Secure.ServerSecurity` section in your config. **Adjust it to your server’s framework and rules** (kicks/bans thresholds, identifiers, etc.).

---

## 3) Configure Entity Security

Set `Config.EntityModule.Enabled = true` in `config.lua` to enable entity protection. Use `Config.EntityModule.LockdownMode` to set the lockdown level, `Limits` to tune spawn limits, and `SecurityWhitelist` to allow specific resources that legitimately spawn entities.

Configure server explosion checks separately in `Config.BlacklistedExplosions` and `Config.CancelOtherExplosions`.

### Upgrading from 1.5.x

Save your active configuration and ban data before replacing the resource folders. Carry your settings forward into the new `config.lua`. The `EventProtector` and `WhitelistEvents` settings and `securenewkey` command were removed in 1.6.0.

Run `secureupdate` in the server console after updating to refresh existing shared-module includes and remove the old key file entries from resource manifests. Restart the full server so every resource loads the current module.

---

## 4) Discord Logs

Add your **Discord webhook URL** to `SecureServe.AdminMenu.Webhook`. Use separate channels/webhooks for admin actions, bans, and security alerts if desired.

> **Tip:** Keep logs in private channels only visible to your staff.

---

## 5) Quick Checklist

* [ ] `[anticheat]` folder contains **SecureServe** and **keep-alive**.
* [ ] `server.cfg` has `ensure [anticheat]` (or individual `ensure` lines).
* [ ] Admin panel opens with **`/ssm`** for licensed admins.
* [ ] `Webhook` set and tested (you should see test messages).
* [ ] Entity **LockdownMode**, **Limits**, and **SecurityWhitelist** tuned to your server.

---

## 6) Troubleshooting

**Admins can’t open `/ssm`**

* Add their license to `SecureServe.AdminMenu.Licenses`.
* Check webhook and that the resource is started.

**Legit scripts get flagged/banned**

* For false entity detections, review the affected resource in `Config.EntityModule.SecurityWhitelist`.
* Consider `Config.EntityModule.LockdownMode = "relaxed"` if you run client-spawned helper props.

**Players hit spawn limits**

* Increase the relevant numbers in `Config.EntityModule.Limits`, but keep them conservative to prevent abuse.

**Explosions blocked that should be allowed**

* Review the affected explosion type in `Config.BlacklistedExplosions` and check `Config.CancelOtherExplosions`.

---

## 7) Safety Tips

* Keep module protections **on**; whitelist **only** trusted, reviewed resources.
* Review logs regularly; adjust limits/whitelists based on real incidents.
* Store webhooks securely and rotate if leaked.

---

## 8) Minimal Example (copy/paste & edit)

```lua
-- Admin
SecureServe.AdminMenu = {
    Webhook = "https://discord.com/api/webhooks/your_webhook_here",
    Licenses = {
        "license:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "license:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    },
    AutoRefresh = { players = 5000, bans = 15000, stats = 10000 }
}

-- Entity security
Config.EntityModule = {
    Enabled = true,
    LockdownMode = "relaxed",
    TakeScreenshot = true,
    SecurityWhitelist = {},
    Limits = { Vehicles = 10, Peds = 12, Objects = 20, Entities = 40 },
}
```

---

**You’re set.** Keep this quickstart handy until the full docs are published.
