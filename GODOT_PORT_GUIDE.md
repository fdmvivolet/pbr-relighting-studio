# Гайд по переносу 2.5D PBR Relighting Studio на Godot 4

Документ описывает пошаговый перенос нашей WebGL2-студии ([app.js](file:///C:/Users/gleb2/OneDrive/Desktop/gays/app.js), [index.html](file:///C:/Users/gleb2/OneDrive/Desktop/gays/index.html)) на **Godot 4.3+ (рендерер Forward+ / Vulkan)**.

---

## 1. Зачем переносить и какой будет выигрыш
- **200–300+ FPS на встроенной графике (AMD Radeon iGPU)** вместо ~90–110 FPS в браузере: исчезает прослойка `Chrome → ANGLE → D3D11 → Compositor`.
- **Нативный HDR-пайплайн:** `WorldEnvironment` в Godot 4 из коробки даёт качественный многоуровневый **Bloom (Glow)** и **ACES Filmic Tone Mapping** — без ручного написания пост-проходов.
- **Автономный `.exe`:** не нужен Python-сервер и `start.bat`, а Drag & Drop файлов (`get_window().files_dropped`) работает напрямую с диском.
- **Авто-обрезка прозрачности спрайтов:** в Godot можно в один клик перевести `Sprite2D` в `Polygon2D` — GPU не тратит ни одного пикселя на пустой фон вокруг персонажа.

---

## 2. Рекомендуемая структура проекта

```text
pbr_studio_godot/
├── project.godot
├── assets/
│   ├── back/          # albedo, normal, roughness, specular, depth, original
│   ├── back2/
│   ├── back3/
│   ├── sprite/
│   └── sprite2/
├── shaders/
│   ├── bake_normal_ao.gdshader   # 1 раз запекает Normal + PaintBump + SSAO
│   ├── back_pbr.gdshader         # PBR-освещение фона (до 8 ламп + тени + небо)
│   ├── back_comp.gdshader        # Быстрый композит кэша + параллакс + рябь + туман
│   ├── sprite_pbr.gdshader       # Спрайт: Toon/PBR, дыхание, Rim, SSS
│   ├── sprite_refl.gdshader      # Сверхлёгкое отражение спрайта в лужах
│   └── post_fx.gdshader          # God Rays, DoF, Lens Flare, Chroma, Grain, До/После
├── scripts/
│   ├── studio_controller.gd      # Состояние, пресеты, JSON, PNG-экспорт, Drag&Drop
│   ├── light_gizmo.gd            # Перетаскиваемые маркеры света и солнца
│   └── weather_particles.gd      # GPUParticles2D (пыль, листья, дождь, снег)
└── scenes/
    └── main.tscn
```

---

## 3. Дерево сцен (`main.tscn`)

```text
Main (Node2D)
├── WorldEnvironment                  # Встроенный ACES Filmic + HDR Glow (Bloom) + Color Grading
├── BakeNormalViewport (SubViewport)  # 2720×1530, UpdateMode = ONCE (запекает Normal+Bump+SSAO)
│   └── BakeRect (ColorRect + bake_normal_ao.gdshader)
├── StaticBackViewport (SubViewport)  # HDR 2D, UpdateMode = ONCE (кэш статичного PBR-фона)
│   └── StaticBackRect (ColorRect + back_pbr.gdshader)
├── SceneRoot (Node2D)                # Основная сцена (16:9)
│   ├── Background (TextureRect / ColorRect + back_comp.gdshader)
│   ├── ReflectionsLayer (Node2D)     # Спрайты-отражения (sprite_refl.gdshader)
│   ├── SpritesLayer (Node2D)         # Персонажи, отсортированные по z_index (sprite_pbr.gdshader)
│   └── WeatherParticles (GPUParticles2D)
├── PostFXLayer (CanvasLayer)         # Поверх сцены (God Rays, DoF, Flare, Chroma, Grain, До/После)
│   └── PostRect (ColorRect + post_fx.gdshader)
├── GizmosLayer (CanvasLayer)         # Маркеры ламп, солнца и шторка До/После
└── UILayer (CanvasLayer)             # Правая панель (Control / VBoxContainer / Collapsible sections)
```

> [!TIP]
> В `Project Settings → Rendering → Viewport` включи **`HDR 2D = true`** — тогда `WorldEnvironment` (Bloom / ACES) заработает прямо поверх 2D-сцены в полноценном 16-битном HDR!

---

## 4. Настройка импорта текстур (важно для качества!)

| Карта | Compression | Mipmaps | Примечание |
| :--- | :--- | :---: | :--- |
| `albedo`, `original` | **Lossless** (или VRAM High) | **ON** | Цветовое пространство sRGB (по умолчанию в Godot) |
| `normal` | **Lossless** | **ON** | В шейдере читать как `hint_normal` или `source_color` = OFF |
| `roughness`, `specular`, `depth` | **Lossless** | **ON** | Лучше упаковать в одну RGB-текстуру `packed.png` (`R=Rough, G=Spec, B=Depth`) |

> [!IMPORTANT]
> В `canvas_item`-шейдерах Godot 4 сэмплеры с аннотацией `source_color` **автоматически** конвертируются из sRGB в Linear на аппаратном уровне (TMU GPU) — делать `pow(c, 2.2)` вручную в шейдере больше не нужно!

---

## 5. Маппинг WebGL2 → Godot 4 Shading Language

Главные отличия синтаксиса при переносе наших шейдеров из [app.js](file:///C:/Users/gleb2/OneDrive/Desktop/gays/app.js):

| WebGL2 GLSL 300 es | Godot 4 `.gdshader` |
| :--- | :--- |
| `in vec2 vTexUv;` | Встроенная переменная `UV` |
| `in vec2 vSceneUv;` | `SCREEN_UV` (для полноэкранного фона) |
| `uniform sampler2D uAlbedo;` | `uniform sampler2D albedo_tex : source_color, filter_linear_mipmap;` |
| `uniform sampler2D uPacked;` | `uniform sampler2D packed_tex : filter_linear_mipmap;` |
| `uniform float uTime;` | Встроенная `TIME` |
| `fragColor = vec4(col, a);` | `COLOR = vec4(col, a);` |
| `uniform vec3 uLightPos[8];` | `uniform vec3 light_pos[8];` (передаётся через `material.set_shader_parameter()`) |
| `toLinear(albedo)` | Автоматически при `: source_color` |
| `toLinear(uDirColor)` | Автоматически при `uniform vec3 dir_color : source_color;` |

### Пример переноса `back_pbr.gdshader` (каркас)
```glsl
shader_type canvas_item;
render_mode unshaded; // Считаем свой 2.5D PBR-свет вручную

const int MAX_LIGHTS = 8;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap;
uniform sampler2D baked_normal_ao : filter_linear_mipmap; // RGB = Normal+Bump, A = SSAO
uniform sampler2D packed_tex : filter_linear_mipmap;      // R = Rough, G = Spec, B = Depth
uniform sampler2D orig_tex : source_color, filter_linear_mipmap;

uniform float aspect = 1.7777778;
uniform float orig_blend : hint_range(0.0, 1.0) = 0.25;
uniform float spec_strength = 1.15;
uniform float depth_strength = 0.85;
uniform float shadow_strength = 0.55;
uniform float rim_strength = 1.05;

uniform vec3 amb_sky : source_color = vec3(0.165, 0.157, 0.322);
uniform vec3 amb_ground : source_color = vec3(0.051, 0.035, 0.102);
uniform float amb_int = 0.25;

uniform int light_count = 0;
uniform vec3 light_pos[MAX_LIGHTS];
uniform vec3 light_color[MAX_LIGHTS]; // Передаём в linear из GDScript
uniform float light_int[MAX_LIGHTS];
uniform float light_rad[MAX_LIGHTS];
uniform int light_type[MAX_LIGHTS];
uniform vec2 light_dir[MAX_LIGHTS];
uniform float light_cone[MAX_LIGHTS];

void fragment() {
    vec3 rsd = texture(packed_tex, UV).rgb;
    float rough_samp = clamp(rsd.r, 0.08, 1.0);
    float spec_samp = rsd.g;
    float depth_samp = rsd.b;

    vec3 albedo = mix(texture(albedo_tex, UV).rgb, texture(orig_tex, UV).rgb, orig_blend);
    vec4 n_ao = texture(baked_normal_ao, UV);
    vec3 N = normalize(n_ao.rgb * 2.0 - 1.0);
    float ao = n_ao.a;

    // 1. Hemisphere Ambient
    vec3 amb = mix(amb_ground, amb_sky, N.y * 0.5 + 0.5);
    vec3 color = albedo * amb * (amb_int * ao);

    // 2. Дальше 1-в-1 переносится наша оптимизированная функция evalLightFast()
    //    и traceDepthShadow() из app.js (без изменений математики!)

    COLOR = vec4(color, 1.0);
}
```

---

## 6. Как реализовать ключевые фичи студии на GDScript

### А. Кэширование статики (0 ms на фон в реальном времени)
В Godot для `BakeNormalViewport` и `StaticBackViewport` ставится:
```gdscript
bake_viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
static_back_viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
```
При изменении любого ползунка или лампы достаточно вызвать:
```gdscript
static_back_viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
```
Godot сам перерендерит текстуру ровно **1 раз** и дальше будет отдавать её как готовую текстуру на скорости GPU blit.

### Б. Экспорт PNG в 2720×1530 (и Скрин 1:1)
```gdscript
func export_png_27k(path: String) -> void:
    export_viewport.size = Vector2i(2720, 1530)
    export_viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
    await RenderingServer.frame_post_draw
    var img: Image = export_viewport.get_texture().get_image()
    img.save_png(path)
```

### В. Drag & Drop своих текстур в окно
```gdscript
func _ready() -> void:
    get_window().files_dropped.connect(_on_files_dropped)

func _on_files_dropped(files: PackedStringArray) -> void:
    for path in files:
        var img := Image.load_from_file(path)
        var tex := ImageTexture.create_from_image(img)
        # Определяем слот по имени файла (albedo / normal / rough / spec / depth / original)
        apply_texture(path.get_file().to_lower(), tex)
```

### Г. Сохранение / загрузка пресетов
Вместо `localStorage` используется `user://state.json` через `FileAccess.open("user://state.json", FileAccess.WRITE)` и `JSON.stringify(state)`.

---

## 7. Пошаговый план переноса (чек-лист)

1. **Создать проект в Godot 4.3+** с рендерером **Forward+** (`HDR 2D = true`, размер окна `1600×900`, Stretch Mode = `canvas_items`, Aspect = `keep`).
2. **Импортировать ассеты** из `back/`, `back2/`, `back3/`, `sprite/`, `sprite2/` (Lossless + Mipmaps).
3. **Написать утилиту Channel Packing** (GDScript-скрипт или `@tool`-скрипт, склеивающий `roughness + specular + depth` в `packed.png`).
4. **Перенести 5 шейдеров** из [app.js](file:///C:/Users/gleb2/OneDrive/Desktop/gays/app.js) в `shaders/*.gdshader`:
   - `bake_normal_ao.gdshader`
   - `back_pbr.gdshader`
   - `back_comp.gdshader`
   - `sprite_pbr.gdshader`
   - `sprite_refl.gdshader`
5. **Настроить `WorldEnvironment`**: включить `Glow` (HDR Bloom), `Tonemap = ACES`, `Adjustment` (Saturation/Contrast).
6. **Перенести `post_fx.gdshader`**: God Rays, Separable DoF, Anamorphic Lens Flare, Chromatic Aberration, Film Grain и шторку «До / После».
7. **Заменить 2D-частицы на `GPUParticles2D`** (пылинки, осенние листья, дождь, снег — 0 нагрузки на CPU).
8. **Собрать UI в `UILayer`** (сворачиваемые секции + счётчик FPS через `Engine.get_frames_per_second()`).
9. **Подключить экспорт PNG 2.7K, Скрин 1:1, Drag & Drop и автосохранение JSON**.
10. **Собрать релизный `.exe`** через *Project → Export → Windows Desktop*.

---

## 8. Главные грабли, которых стоит избежать при переносе
- **Не включай `MSAA 2D`** в Project Settings — на полноэкранных шейдерах он только ест память.
- **Убедись, что у спрайтов включён `Polygon2D` (или Tight Mesh)** — в редакторе Godot выбери `Sprite2D → Sprite2D (вверху) → Convert to Polygon2D`, чтобы GPU вообще не обрабатывал прозрачные области.
- **Не используй стандартные `PointLight2D` Godot вместо нашего шейдера**, если нужна 3D-глубина `Z` и `Depth Shadows`: стандартный `PointLight2D` плоский (2D), а наш кастомный шейдер даёт настоящий 2.5D-объём, Rim Light позади персонажа и тени по `Depth Map`.
