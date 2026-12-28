import {
  resolveLocalePreference,
  type Locale,
} from "@locallab/ui/localization";
import { serverModelListState } from "@locallab/models/catalog";

export const LANGUAGE_CHOICES = [
  { id: "system", label: "System Default", flag: "" },
  { id: "en", label: "English", flag: "🇺🇸" },
  { id: "es", label: "Español", flag: "🇪🇸" },
  { id: "de", label: "Deutsch", flag: "🇩🇪" },
  { id: "fr", label: "Français", flag: "🇫🇷" },
  { id: "ru", label: "Русский", flag: "🇷🇺" },
  { id: "zh", label: "中文", flag: "🇨🇳" },
] as const;

export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number]["id"];

export interface ModelsChrome {
  readonly title: string;
  readonly phoneTitle: string;
  readonly intro: string;
  readonly language: string;
  readonly selectLanguage: string;
  readonly modelSelection: string;
  readonly none: string;
  readonly engineChoose: string;
  readonly engineStay: string;
  readonly unload: string;
  readonly nextLoad: string;
  readonly nothingLoaded: string;
  readonly browseOnDevice: string;
  readonly searchDevices: string;
  readonly searchServer: string;
  readonly all: string;
  readonly downloaded: string;
  readonly group: string;
  readonly modelsWord: string;
  readonly importGguf: string;
  readonly importGgufDetail: string;
  readonly importMlx: string;
  readonly importMlxDetail: string;
  readonly importedKept: string;
  readonly huggingFace: string;
  readonly browse: string;
  readonly pasteLink: string;
  readonly chatModels: string;
  readonly compatible: string;
  readonly noKey: string;
  readonly resolveLink: string;
  readonly cancelDownload: string;
  readonly queuedDownload: string;
  readonly downloadCanceled: string;
  readonly noModels: string;
  readonly unreachableDetail: string;
  readonly test: string;
  readonly tightRam: string;
  readonly inUse: string;
  readonly useModel: string;
  readonly download: string;
  readonly reasoning: string;
  readonly images: string;
  readonly onPhone: string;
  readonly connected: string;
  readonly close: string;
}

const unreachable = serverModelListState(false);

const en: ModelsChrome = {
  title: "Models",
  phoneTitle: "Your models",
  intro:
    "Chat offline on this phone, or choose a model from a saved connection.",
  language: "Language",
  selectLanguage: "Select Language",
  modelSelection: "Model Selection",
  none: "None",
  engineChoose: "Choose how models run on this device.",
  engineStay: "The model stays loaded between messages.",
  unload: "Unload model (free memory)",
  nextLoad: "The next message loads the model again.",
  nothingLoaded: "No model is loaded.",
  browseOnDevice: "Browse on-device models",
  searchDevices: "Search on-device models",
  searchServer: "Search server models",
  all: "All",
  downloaded: "Downloaded",
  group: "Group",
  modelsWord: "models",
  importGguf: "Import GGUF file",
  importGgufDetail: "Single .gguf model file",
  importMlx: "Import MLX folder",
  importMlxDetail: "Folder with config.json and .safetensors",
  importedKept: "Imported. The original file is still in place.",
  huggingFace: "Hugging Face",
  browse: "Browse",
  pasteLink: "Paste link",
  chatModels: "Chat models",
  compatible: "LM Studio compatible",
  noKey: "Browse GGUF models — no API key needed.",
  resolveLink: "Resolve link",
  cancelDownload: "Cancel download",
  queuedDownload: "Download queued",
  downloadCanceled: "Download canceled",
  noModels:
    unreachable.kind === "unreachable"
      ? unreachable.title
      : "No models available",
  unreachableDetail:
    unreachable.kind === "unreachable"
      ? unreachable.detail
      : "This server could not be reached.",
  test: unreachable.kind === "unreachable" ? unreachable.action : "Test",
  tightRam: "May be tight on RAM",
  inUse: "In use",
  useModel: "Use",
  download: "Download",
  reasoning: "Reasoning",
  images: "Images",
  onPhone: "On this phone",
  connected: "Connected models",
  close: "Close",
};

const es: ModelsChrome = {
  title: "Modelos",
  phoneTitle: "Tus modelos",
  intro:
    "Chatea sin conexión en este teléfono o elige un modelo de una conexión guardada.",
  language: "Idioma",
  selectLanguage: "Elegir idioma",
  modelSelection: "Selección de modelo",
  none: "Ninguno",
  engineChoose: "Elige cómo se ejecutan los modelos en este dispositivo.",
  engineStay: "El modelo permanece cargado entre mensajes.",
  unload: "Descargar modelo (liberar memoria)",
  nextLoad: "El siguiente mensaje vuelve a cargar el modelo.",
  nothingLoaded: "No hay ningún modelo cargado.",
  browseOnDevice: "Explorar modelos en el dispositivo",
  searchDevices: "Buscar modelos en el dispositivo",
  searchServer: "Buscar modelos del servidor",
  all: "Todos",
  downloaded: "Descargados",
  group: "Agrupar",
  modelsWord: "modelos",
  importGguf: "Importar archivo GGUF",
  importGgufDetail: "Un solo archivo .gguf",
  importMlx: "Importar carpeta MLX",
  importMlxDetail: "Carpeta con config.json y .safetensors",
  importedKept: "Importado. El archivo original sigue en su sitio.",
  huggingFace: "Hugging Face",
  browse: "Explorar",
  pasteLink: "Pegar enlace",
  chatModels: "Modelos de chat",
  compatible: "Compatible con LM Studio",
  noKey: "Explora modelos GGUF — no hace falta una clave de API.",
  resolveLink: "Resolver enlace",
  cancelDownload: "Cancelar descarga",
  queuedDownload: "Descarga en cola",
  downloadCanceled: "Descarga cancelada",
  noModels: "No hay modelos disponibles",
  unreachableDetail: "No se pudo alcanzar este servidor.",
  test: "Probar",
  tightRam: "Puede quedar justa la memoria",
  inUse: "En uso",
  useModel: "Usar",
  download: "Descargar",
  reasoning: "Razonamiento",
  images: "Imágenes",
  onPhone: "En este teléfono",
  connected: "Modelos conectados",
  close: "Cerrar",
};

const de: ModelsChrome = {
  title: "Modelle",
  phoneTitle: "Ihre Modelle",
  intro:
    "Chatten Sie offline auf diesem Telefon oder wählen Sie ein Modell von einer gespeicherten Verbindung.",
  language: "Sprache",
  selectLanguage: "Sprache wählen",
  modelSelection: "Modellauswahl",
  none: "Keine",
  engineChoose: "Wählen Sie, wie Modelle auf diesem Gerät laufen.",
  engineStay: "Das Modell bleibt zwischen Nachrichten geladen.",
  unload: "Modell entladen (Speicher freigeben)",
  nextLoad: "Die nächste Nachricht lädt das Modell erneut.",
  nothingLoaded: "Es ist kein Modell geladen.",
  browseOnDevice: "Modelle auf dem Gerät durchsuchen",
  searchDevices: "Modelle auf dem Gerät suchen",
  searchServer: "Servermodelle suchen",
  all: "Alle",
  downloaded: "Heruntergeladen",
  group: "Gruppe",
  modelsWord: "Modelle",
  importGguf: "GGUF-Datei importieren",
  importGgufDetail: "Eine einzelne .gguf-Datei",
  importMlx: "MLX-Ordner importieren",
  importMlxDetail: "Ordner mit config.json und .safetensors",
  importedKept: "Importiert. Die Originaldatei bleibt an ihrem Ort.",
  huggingFace: "Hugging Face",
  browse: "Durchsuchen",
  pasteLink: "Link einfügen",
  chatModels: "Chat-Modelle",
  compatible: "LM-Studio-kompatibel",
  noKey: "GGUF-Modelle durchsuchen — kein API-Schlüssel nötig.",
  resolveLink: "Link auflösen",
  cancelDownload: "Download abbrechen",
  queuedDownload: "Download in der Warteschlange",
  downloadCanceled: "Download abgebrochen",
  noModels: "Keine Modelle verfügbar",
  unreachableDetail: "Dieser Server ist nicht erreichbar.",
  test: "Testen",
  tightRam: "Kann den Arbeitsspeicher belasten",
  inUse: "In Verwendung",
  useModel: "Verwenden",
  download: "Herunterladen",
  reasoning: "Denken",
  images: "Bilder",
  onPhone: "Auf diesem Telefon",
  connected: "Verbundene Modelle",
  close: "Schließen",
};

const fr: ModelsChrome = {
  title: "Modèles",
  phoneTitle: "Vos modèles",
  intro:
    "Discutez hors ligne sur ce téléphone, ou choisissez un modèle d’une connexion enregistrée.",
  language: "Langue",
  selectLanguage: "Choisir la langue",
  modelSelection: "Sélection du modèle",
  none: "Aucun",
  engineChoose: "Choisissez comment les modèles s’exécutent sur cet appareil.",
  engineStay: "Le modèle reste chargé entre les messages.",
  unload: "Décharger le modèle (libérer la mémoire)",
  nextLoad: "Le prochain message recharge le modèle.",
  nothingLoaded: "Aucun modèle n’est chargé.",
  browseOnDevice: "Parcourir les modèles sur l’appareil",
  searchDevices: "Rechercher des modèles sur l’appareil",
  searchServer: "Rechercher des modèles du serveur",
  all: "Tous",
  downloaded: "Téléchargés",
  group: "Groupe",
  modelsWord: "modèles",
  importGguf: "Importer un fichier GGUF",
  importGgufDetail: "Un seul fichier .gguf",
  importMlx: "Importer un dossier MLX",
  importMlxDetail: "Dossier avec config.json et des .safetensors",
  importedKept: "Importé. Le fichier d’origine est toujours en place.",
  huggingFace: "Hugging Face",
  browse: "Parcourir",
  pasteLink: "Coller un lien",
  chatModels: "Modèles de discussion",
  compatible: "Compatible LM Studio",
  noKey: "Parcourez des modèles GGUF — aucune clé d’API n’est nécessaire.",
  resolveLink: "Résoudre le lien",
  cancelDownload: "Annuler le téléchargement",
  queuedDownload: "Téléchargement en file",
  downloadCanceled: "Téléchargement annulé",
  noModels: "Aucun modèle disponible",
  unreachableDetail: "Ce serveur est injoignable.",
  test: "Tester",
  tightRam: "La mémoire peut être juste",
  inUse: "En cours d’utilisation",
  useModel: "Utiliser",
  download: "Télécharger",
  reasoning: "Raisonnement",
  images: "Images",
  onPhone: "Sur ce téléphone",
  connected: "Modèles connectés",
  close: "Fermer",
};

const ru: ModelsChrome = {
  title: "Модели",
  phoneTitle: "Ваши модели",
  intro:
    "Общайтесь офлайн на этом телефоне или выберите модель из сохранённого подключения.",
  language: "Язык",
  selectLanguage: "Выбрать язык",
  modelSelection: "Выбор модели",
  none: "Нет",
  engineChoose: "Выберите, как модели работают на этом устройстве.",
  engineStay: "Модель остаётся загруженной между сообщениями.",
  unload: "Выгрузить модель (освободить память)",
  nextLoad: "Следующее сообщение снова загрузит модель.",
  nothingLoaded: "Ни одна модель не загружена.",
  browseOnDevice: "Модели на устройстве",
  searchDevices: "Искать модели на устройстве",
  searchServer: "Искать модели сервера",
  all: "Все",
  downloaded: "Скачанные",
  group: "Группа",
  modelsWord: "моделей",
  importGguf: "Импорт файла GGUF",
  importGgufDetail: "Один файл .gguf",
  importMlx: "Импорт папки MLX",
  importMlxDetail: "Папка с config.json и .safetensors",
  importedKept: "Импортировано. Исходный файл остаётся на месте.",
  huggingFace: "Hugging Face",
  browse: "Обзор",
  pasteLink: "Вставить ссылку",
  chatModels: "Чат-модели",
  compatible: "Совместимо с LM Studio",
  noKey: "Обзор моделей GGUF — ключ API не нужен.",
  resolveLink: "Разобрать ссылку",
  cancelDownload: "Отменить загрузку",
  queuedDownload: "Загрузка в очереди",
  downloadCanceled: "Загрузка отменена",
  noModels: "Нет доступных моделей",
  unreachableDetail: "Не удалось связаться с этим сервером.",
  test: "Проверить",
  tightRam: "Может не хватить памяти",
  inUse: "Используется",
  useModel: "Использовать",
  download: "Скачать",
  reasoning: "Рассуждение",
  images: "Изображения",
  onPhone: "На этом телефоне",
  connected: "Подключённые модели",
  close: "Закрыть",
};

const zh: ModelsChrome = {
  title: "模型",
  phoneTitle: "你的模型",
  intro: "在这台手机上离线聊天，或从已保存的连接中选择模型。",
  language: "语言",
  selectLanguage: "选择语言",
  modelSelection: "模型选择",
  none: "无",
  engineChoose: "选择模型在这台设备上的运行方式。",
  engineStay: "模型会在消息之间保持加载。",
  unload: "卸载模型（释放内存）",
  nextLoad: "下一条消息会重新加载模型。",
  nothingLoaded: "没有已加载的模型。",
  browseOnDevice: "浏览设备上的模型",
  searchDevices: "搜索设备上的模型",
  searchServer: "搜索服务器模型",
  all: "全部",
  downloaded: "已下载",
  group: "分组",
  modelsWord: "个模型",
  importGguf: "导入 GGUF 文件",
  importGgufDetail: "单个 .gguf 模型文件",
  importMlx: "导入 MLX 文件夹",
  importMlxDetail: "含 config.json 和 .safetensors 的文件夹",
  importedKept: "已导入。原始文件仍留在原处。",
  huggingFace: "Hugging Face",
  browse: "浏览",
  pasteLink: "粘贴链接",
  chatModels: "聊天模型",
  compatible: "兼容 LM Studio",
  noKey: "浏览 GGUF 模型 — 不需要 API 密钥。",
  resolveLink: "解析链接",
  cancelDownload: "取消下载",
  queuedDownload: "下载已排队",
  downloadCanceled: "下载已取消",
  noModels: "没有可用的模型",
  unreachableDetail: "无法连接到此服务器。",
  test: "测试",
  tightRam: "内存可能紧张",
  inUse: "使用中",
  useModel: "使用",
  download: "下载",
  reasoning: "推理",
  images: "图像",
  onPhone: "在这台手机上",
  connected: "已连接的模型",
  close: "关闭",
};

const catalogs: Record<Locale, ModelsChrome> = { en, es, de, fr, ru, zh };

export function currentSystemLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || "en";
  } catch {
    return "en";
  }
}

/** Chrome follows the choice. A persona prompt is returned unchanged. */
export function presentModelsLanguage(input: {
  choice: LanguageChoice;
  systemLocale: string;
  personaPrompt: string;
}): { chrome: ModelsChrome; personaPrompt: string; locale: Locale } {
  const locale =
    input.choice === "system"
      ? resolveLocalePreference(undefined, input.systemLocale)
      : resolveLocalePreference(input.choice, input.systemLocale);
  return {
    locale,
    chrome: catalogs[locale],
    personaPrompt: input.personaPrompt,
  };
}
