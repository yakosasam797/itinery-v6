import { Icon, type IconName } from "@paryatech/ui";
import type { WeatherCondition } from "./weather-normals";

const weatherIcons: Record<WeatherCondition, IconName> = {
  sunny: "sun", "partly-cloudy": "cloud-sun", cloudy: "cloud",
  "light-showers": "cloud-rain", rainy: "cloud-rain", storms: "cloud-lightning",
  hazy: "haze", cold: "snowflake", snow: "snowflake",
};

export function WeatherIcon({ condition }: { condition: WeatherCondition }) {
  return <Icon name={weatherIcons[condition]} />;
}
