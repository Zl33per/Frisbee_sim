Add-Type -AssemblyName System.Drawing

$baseDir = 'f:\New\Frisbee_sim\ios-app\FrisbeeTactics\Assets.xcassets\AppIcon.appiconset'
$master = Join-Path $baseDir 'AppIcon-1024.png'

$bmp = New-Object System.Drawing.Bitmap 1024,1024
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::FromArgb(245,248,255))

$rect = New-Object System.Drawing.Rectangle 0,0,1024,1024
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect,[System.Drawing.Color]::FromArgb(32,181,106),[System.Drawing.Color]::FromArgb(14,91,56),45)
$g.FillRectangle($bg,$rect)

$overlayBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(40,255,255,255))
$g.FillEllipse($overlayBrush,110,110,804,804)

$midPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(150,255,255,255)),18
$g.DrawLine($midPen,512,120,512,904)

$dashPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(110,255,255,255)),10
$dashPen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
$g.DrawRectangle($dashPen,90,180,120,664)
$g.DrawRectangle($dashPen,814,180,120,664)

$discShadow = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(45,0,0,0))
$g.FillEllipse($discShadow,298,300,440,440)
$discBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$g.FillEllipse($discBrush,280,280,440,440)

$outerPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(199,199,204)),8
$g.DrawEllipse($outerPen,280,280,440,440)

$orangePen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255,149,0)),14
$g.DrawArc($orangePen,330,420,340,150,0,180)

$greenPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(52,199,89)),8
$g.DrawEllipse($greenPen,360,445,280,110)

$redBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,59,48))
$blueBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(0,122,255))
$numberFont = New-Object System.Drawing.Font('Segoe UI',54,[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)
$numberFormat = New-Object System.Drawing.StringFormat
$numberFormat.Alignment = [System.Drawing.StringAlignment]::Center
$numberFormat.LineAlignment = [System.Drawing.StringAlignment]::Center

$g.FillEllipse($redBrush,170,720,120,120)
$g.DrawString('1',$numberFont,[System.Drawing.Brushes]::White,[System.Drawing.RectangleF]::new(170,720,120,120),$numberFormat)
$g.FillEllipse($blueBrush,734,180,120,120)
$g.DrawString('2',$numberFont,[System.Drawing.Brushes]::White,[System.Drawing.RectangleF]::new(734,180,120,120),$numberFormat)

$bmp.Save($master,[System.Drawing.Imaging.ImageFormat]::Png)

$sizes = @(
    @{File='Icon-20@2x.png'; Size=40},
    @{File='Icon-20@3x.png'; Size=60},
    @{File='Icon-29@2x.png'; Size=58},
    @{File='Icon-29@3x.png'; Size=87},
    @{File='Icon-40@2x.png'; Size=80},
    @{File='Icon-40@3x.png'; Size=120},
    @{File='Icon-60@2x.png'; Size=120},
    @{File='Icon-60@3x.png'; Size=180},
    @{File='Icon-20~ipad.png'; Size=20},
    @{File='Icon-20@2x~ipad.png'; Size=40},
    @{File='Icon-29~ipad.png'; Size=29},
    @{File='Icon-29@2x~ipad.png'; Size=58},
    @{File='Icon-40~ipad.png'; Size=40},
    @{File='Icon-40@2x~ipad.png'; Size=80},
    @{File='Icon-76.png'; Size=76},
    @{File='Icon-76@2x.png'; Size=152},
    @{File='Icon-83.5@2x.png'; Size=167},
    @{File='Icon-1024.png'; Size=1024}
)

foreach ($item in $sizes) {
    $icon = New-Object System.Drawing.Bitmap $item.Size, $item.Size
    $ig = [System.Drawing.Graphics]::FromImage($icon)
    $ig.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $ig.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $ig.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $ig.DrawImage($bmp,0,0,$item.Size,$item.Size)
    $path = Join-Path $baseDir $item.File
    $icon.Save($path,[System.Drawing.Imaging.ImageFormat]::Png)
    $ig.Dispose()
    $icon.Dispose()
}

$g.Dispose()
$bmp.Dispose()
