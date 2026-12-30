package in.personalplanner.privateledger;

import android.content.Context;
import android.graphics.*;
import android.view.View;
import java.time.LocalDate;
import java.util.Arrays;

// Created programmatically with an encrypted ledger's report, never inflated from XML.
@android.annotation.SuppressLint("ViewConstructor")
final class SpendingChart extends View {
    private final Periods stats;
    private final Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path curve = new Path();
    private final Path area = new Path();
    private final float dp;
    private final long peak;
    private float height, step, peakX;
    private Shader line, wash;

    SpendingChart(Context context, Periods stats) {
        super(context);
        this.stats = stats;
        peak = Arrays.stream(stats.bars).max().orElse(0);
        dp = getResources().getDisplayMetrics().density;
        pen.setTypeface(getResources().getFont(R.font.urbanist_500medium));
        pen.setTextAlign(Paint.Align.CENTER);
        pen.setTextSize(12 * dp);
        setMinimumHeight(Math.round(175 * dp));
    }

    @Override protected void onSizeChanged(int w, int h, int oldW, int oldH) {
        height = h - 28 * dp;
        step = (w - 28 * dp) / (stats.bars.length - 1);
        line = new LinearGradient(0,0,w,0,new int[]{0xff249aff,0xff5ce6ba,0xffdbfa25},null,Shader.TileMode.CLAMP);
        wash = new LinearGradient(0,0,0,height,0x55bffc61,0x0127a3ee,Shader.TileMode.CLAMP);
        curve.reset();
        float x = 14 * dp, y = height;
        LocalDate today = LocalDate.now(Debit.IST);
        for (int i=0; i<stats.bars.length; i++) {
            LocalDate period = stats.mode == Periods.Mode.Yearly ? stats.first.plusMonths(i) : stats.first.plusDays(i);
            if (period.isAfter(today)) break;
            float next = peak == 0 ? height : height - (height - 12 * dp) * stats.bars[i] / peak;
            if (i == 0) curve.moveTo(x,next);
            else {
                float mid = x + step / 2;
                x += step;
                curve.cubicTo(mid,y,mid,next,x,next);
            }
            if (stats.bars[i] == peak) peakX = x;
            y = next;
        }
        area.set(curve);
        area.lineTo(x,height);
        area.lineTo(14 * dp,height);
        area.close();
    }

    @Override protected void onDraw(Canvas canvas) {
        pen.setColor(0x20ffffff);
        pen.setStrokeWidth(dp);
        for (int i=0; i<=4; i++) canvas.drawLine(14*dp,height*i/4,getWidth()-14*dp,height*i/4,pen);
        pen.setColor(0xffbad4c6);
        for (int i=0; i<stats.bars.length; i++) canvas.drawText(stats.label(i),14*dp+i*step,height+20*dp,pen);
        pen.setColor(Color.WHITE);
        pen.setShader(wash);
        canvas.drawPath(area,pen);
        pen.setShader(line);
        pen.setStyle(Paint.Style.STROKE);
        pen.setStrokeWidth(2.5f * dp);
        canvas.drawPath(curve,pen);
        pen.setShader(null);
        pen.setStyle(Paint.Style.FILL);
        if (peak > 0) {
            pen.setColor(0x45dbfa25);
            canvas.drawCircle(peakX,12*dp,9*dp,pen);
            pen.setColor(0xffdbfa25);
            canvas.drawCircle(peakX,12*dp,4*dp,pen);
        }
    }
}
