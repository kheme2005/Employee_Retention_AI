"""Derived inputs shared by offline feature engineering and the web API."""


def add_employee_features(df):
    """Add four columns in training order to the supplied dataframe."""
    total = df["TotalWorkingYears"]
    tenure = df["YearsAtCompany"]

    def ratio(numerator, denominator):
        return numerator.div(denominator.where(denominator != 0)).fillna(0.0)

    df["PreviousExperienceYears"] = total - tenure
    df["CompanyTenureRatio"] = ratio(tenure, total)
    df["RoleTenureRatio"] = ratio(df["YearsInCurrentRole"], tenure)
    df["CompaniesPerWorkingYear"] = ratio(df["NumCompaniesWorked"], total)
    return df
