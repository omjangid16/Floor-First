import { useEffect, useState } from "react";
import api from "@/lib/api";

let cachedWebsiteSettings = null;
let pendingRequest = null;
const listeners = new Set();

const notifyListeners = (nextData) => {
  listeners.forEach((listener) => listener(nextData));
};

export const setCachedWebsiteSettings = (contactInformation) => {
  if (!contactInformation) return;
  cachedWebsiteSettings = {
    ...(cachedWebsiteSettings || {}),
    contactInformation,
  };
  notifyListeners(cachedWebsiteSettings);
};

export const refreshWebsiteSettings = async () => {
  try {
    const res = await api.get("/website-settings");
    if (res && typeof res === "object") {
      cachedWebsiteSettings = res;
      notifyListeners(cachedWebsiteSettings);
    }
    return res;
  } catch {
    return cachedWebsiteSettings;
  }
};

export const usePublicWebsiteSettingsQuery = () => {
  const [data, setData] = useState(cachedWebsiteSettings);

  useEffect(() => {
    let active = true;
    const handleUpdate = (next) => {
      if (active) setData(next);
    };
    listeners.add(handleUpdate);

    if (!cachedWebsiteSettings) {
      if (!pendingRequest) {
        pendingRequest = api
          .get("/website-settings")
          .then((res) => {
            if (res && typeof res === "object") {
              cachedWebsiteSettings = res;
              notifyListeners(res);
            }
            return res;
          })
          .catch(() => null)
          .finally(() => {
            pendingRequest = null;
          });
      }
    }

    return () => {
      active = false;
      listeners.delete(handleUpdate);
    };
  }, []);

  return { data };
};
