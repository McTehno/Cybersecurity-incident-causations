import numpy as np
import plotly.graph_objects as go


def create_geographic_distribution(
    data,
    categories,
    total_column,
    category_label,
    title
):
    totals = data[total_column].replace(0, np.nan)

    max_count = data[categories].max().max()

    color_ticks = [
        v for v in [0, 1, 10, 100, 1000, 10000]
        if v <= max_count
    ]

    def get_category_data(category):
        counts = data[category]
        shares = counts.div(totals) * 100

        customdata = np.column_stack([
            counts,
            shares,
            data[total_column]
        ])

        return counts, shares, customdata

    counts, shares, customdata = get_category_data(categories[0])

    hovertemplate = (
        "<b>%{text}</b><br>"
        "Documented incidents: %{customdata[0]:,.0f}<br>"
        "Relative share: %{customdata[1]:.1f}%<br>"
        "Total classified incidents: %{customdata[2]:,.0f}"
        "<extra></extra>"
    )

    common = dict(
        locations=data.index,
        locationmode="ISO-3",
        text=data["country_name"],
        customdata=customdata,
        colorscale="YlOrRd",
        marker_line_color="white",
        marker_line_width=0.5,
        hovertemplate=hovertemplate
    )

    fig = go.Figure()

    fig.add_trace(go.Choropleth(
        **common,
        z=np.log10(counts + 1),
        zmin=0,
        zmax=np.log10(max_count + 1),
        visible=True,
        colorbar=dict(
            title="Incidents",
            tickvals=np.log10(np.array(color_ticks) + 1),
            ticktext=[f"{v:,}" for v in color_ticks]
        )
    ))

    fig.add_trace(go.Choropleth(
        **common,
        z=shares,
        zmin=0,
        zmax=100,
        visible=False,
        colorbar=dict(
            title="Share (%)",
            ticksuffix="%"
        )
    ))

    category_buttons = []

    for category in categories:
        counts, shares, customdata = get_category_data(category)

        category_buttons.append(dict(
            label=category,
            method="update",
            args=[
                {
                    "z": [np.log10(counts + 1), shares],
                    "customdata": [customdata, customdata]
                },
                {
                    "title.text": (
                        f"{title}<br>"
                        f"<sup>{category} | 2014–2024</sup>"
                    )
                }
            ]
        ))

    metric_buttons = [
        dict(
            label="Absolute count",
            method="restyle",
            args=[{"visible": [True, False]}]
        ),
        dict(
            label="Relative share (%)",
            method="restyle",
            args=[{"visible": [False, True]}]
        )
    ]

    fig.update_geos(
        projection_type="natural earth",
        showframe=False,
        showcoastlines=True,
        coastlinecolor="#B0B0B0",
        showcountries=True,
        countrycolor="white",
        showland=True,
        landcolor="#E5E7EB",
        showocean=True,
        oceancolor="white"
    )

    fig.update_layout(
        title=dict(
            text=f"{title}<br><sup>{categories[0]} | 2014–2024</sup>",
            x=0.5
        ),
        updatemenus=[
            dict(
                buttons=category_buttons,
                direction="down",
                x=0.02,
                y=1.02,
                xanchor="left",
                yanchor="top"
            ),
            dict(
                buttons=metric_buttons,
                direction="down",
                x=0.98,
                y=1.02,
                xanchor="right",
                yanchor="top"
            )
        ],
        annotations=[
            dict(
                text=category_label,
                x=0.02,
                y=1.06,
                xref="paper",
                yref="paper",
                showarrow=False,
                xanchor="left"
            ),
            dict(
                text="Display metric",
                x=0.98,
                y=1.06,
                xref="paper",
                yref="paper",
                showarrow=False,
                xanchor="right"
            )
        ],
        height=700,
        margin=dict(l=20, r=20, t=140, b=20),
        paper_bgcolor="white"
    )

    return fig